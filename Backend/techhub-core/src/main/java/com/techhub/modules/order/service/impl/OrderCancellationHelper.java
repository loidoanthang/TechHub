package com.techhub.modules.order.service.impl;

import com.techhub.modules.order.entity.Order;
import com.techhub.modules.order.entity.OrderItem;
import com.techhub.modules.order.enums.OrderStatus;
import com.techhub.modules.order.repository.OrderItemRepository;
import com.techhub.modules.order.repository.OrderRepository;
import com.techhub.modules.payment.entity.Payment;
import com.techhub.modules.payment.entity.RefundTransaction;
import com.techhub.modules.payment.enums.PaymentMethod;
import com.techhub.modules.payment.enums.PaymentStatus;
import com.techhub.modules.payment.enums.RefundMethod;
import com.techhub.modules.payment.enums.RefundStatus;
import com.techhub.modules.payment.repository.PaymentRepository;
import com.techhub.modules.payment.repository.RefundTransactionRepository;
import com.techhub.modules.product.entity.ProductVariant;
import com.techhub.modules.product.repository.ProductVariantRepository;
import com.techhub.modules.voucher.entity.Voucher;
import com.techhub.modules.voucher.entity.VoucherRedemption;
import com.techhub.modules.voucher.enums.VoucherRedemptionStatus;
import com.techhub.modules.voucher.repository.VoucherRedemptionRepository;
import com.techhub.modules.voucher.repository.VoucherRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Collectors;

@Component
@RequiredArgsConstructor
@Slf4j
public class OrderCancellationHelper {

    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final ProductVariantRepository productVariantRepository;
    private final PaymentRepository paymentRepository;
    private final RefundTransactionRepository refundTransactionRepository;
    private final VoucherRedemptionRepository voucherRedemptionRepository;
    private final VoucherRepository voucherRepository;

    /**
     * Restore product variant stock quantities with sorted variant IDs to prevent deadlocks.
     */
    public void restoreOrderInventory(Order order) {
        List<OrderItem> items = orderItemRepository.findByOrderId(order.getId());
        if (items == null || items.isEmpty()) {
            return;
        }

        List<UUID> variantIds = items.stream()
                .map(OrderItem::getProductVariant)
                .filter(Objects::nonNull)
                .map(ProductVariant::getId)
                .filter(Objects::nonNull)
                .distinct()
                .sorted()
                .toList();

        if (variantIds.isEmpty()) {
            return;
        }

        List<ProductVariant> variants = productVariantRepository.findAllByIdInForUpdate(variantIds);
        Map<UUID, ProductVariant> variantMap = variants.stream()
                .collect(Collectors.toMap(ProductVariant::getId, v -> v));

        for (OrderItem item : items) {
            if (item.getProductVariant() != null && item.getProductVariant().getId() != null) {
                ProductVariant variant = variantMap.get(item.getProductVariant().getId());
                if (variant != null) {
                    variant.setStockQuantity(variant.getStockQuantity() + item.getQuantity());
                }
            }
        }
        productVariantRepository.saveAll(variants);
        log.info("Restored inventory for cancelled order {}", order.getId());
    }

    /**
     * Process payment compensation (PAID mock refund, COD adjustment, or VNPAY PENDING/FAILED cancel).
     */
    public void processCancellationPayment(Order order, LocalDateTime now, String refundIdPrefix) {
        Payment rawPayment = order.getPayment();
        if (rawPayment == null || rawPayment.getId() == null) {
            return;
        }

        Payment payment = paymentRepository.findByIdForUpdate(rawPayment.getId())
                .orElse(rawPayment);
        BigDecimal orderAmt = Objects.requireNonNullElse(order.getTotalAmount(), BigDecimal.ZERO);

        if (payment.getStatus() == PaymentStatus.PAID) {
            BigDecimal currentRefunded = Objects.requireNonNullElse(payment.getRefundedAmount(), BigDecimal.ZERO);
            payment.setRefundedAmount(currentRefunded.add(orderAmt));
            payment.setUpdatedAt(now);
            paymentRepository.save(payment);

            RefundMethod refundMethod = payment.getPaymentMethod() == PaymentMethod.VNPAY
                    ? RefundMethod.GATEWAY_REFUND
                    : RefundMethod.BANK_TRANSFER_MANUAL;

            String gatewayRefundId = refundIdPrefix
                    + (order.getOrderNumber() != null ? order.getOrderNumber() + "_" : "")
                    + UUID.randomUUID().toString().substring(0, 8);

            RefundTransaction refundTx = RefundTransaction.builder()
                    .payment(payment)
                    .order(order)
                    .amount(orderAmt)
                    .refundMethod(refundMethod)
                    .status(RefundStatus.SUCCESS)
                    .gatewayRefundId(gatewayRefundId)
                    .createdAt(now)
                    .build();
            refundTransactionRepository.save(refundTx);
            log.info("Created refund transaction for cancelled order {}: amount={}", order.getId(), orderAmt);
        } else if (payment.getPaymentMethod() == PaymentMethod.COD) {
            BigDecimal currentAmt = Objects.requireNonNullElse(payment.getAmount(), BigDecimal.ZERO);
            payment.setAmount(currentAmt.subtract(orderAmt).max(BigDecimal.ZERO));

            if (areAllSiblingsCancelled(payment.getId(), order.getId())) {
                payment.setStatus(PaymentStatus.CANCELLED);
            }
            payment.setUpdatedAt(now);
            paymentRepository.save(payment);
            log.info("Updated COD payment {} amount after order {} cancellation", payment.getId(), order.getId());
        } else if (payment.getPaymentMethod() == PaymentMethod.VNPAY
                && (payment.getStatus() == PaymentStatus.PENDING || payment.getStatus() == PaymentStatus.FAILED)) {
            if (areAllSiblingsCancelled(payment.getId(), order.getId())) {
                payment.setStatus(PaymentStatus.CANCELLED);
                payment.setUpdatedAt(now);
                paymentRepository.save(payment);
                log.info("Marked VNPAY payment {} as CANCELLED after all orders cancelled", payment.getId());
            }
        }
    }

    /**
     * Release order-level vouchers and (when all sibling orders are cancelled) platform vouchers attached to payment.
     */
    public void releaseOrderVouchers(Order order, LocalDateTime now) {
        releaseOrderLevelVouchers(order, now);

        if (order.getPayment() != null && order.getPayment().getId() != null
                && areAllSiblingsCancelled(order.getPayment().getId(), order.getId())) {
            releasePlatformVouchersForPayment(order.getPayment().getId(), now);
        }
    }

    /**
     * Cancel an entire unpaid VNPAY payment cluster (all sibling orders in PENDING_PAYMENT),
     * restoring inventory, releasing order & platform vouchers, and marking Payment CANCELLED.
     */
    public List<Order> cancelPendingVNPayCluster(Order triggerOrder, String cancelNote, LocalDateTime now) {
        Payment rawPayment = triggerOrder.getPayment();
        if (rawPayment == null || rawPayment.getId() == null) {
            return List.of();
        }

        Payment payment = paymentRepository.findByIdForUpdate(rawPayment.getId())
                .orElse(rawPayment);

        List<Order> siblings = orderRepository.findByPaymentId(payment.getId());
        List<Order> ordersToCancel = new ArrayList<>();

        if (siblings == null || siblings.isEmpty()) {
            ordersToCancel.add(triggerOrder);
        } else {
            List<UUID> otherIds = siblings.stream()
                    .map(Order::getId)
                    .filter(id -> !Objects.equals(id, triggerOrder.getId()))
                    .sorted(Comparator.naturalOrder())
                    .toList();

            ordersToCancel.add(triggerOrder);
            for (UUID siblingId : otherIds) {
                orderRepository.findByIdForUpdate(siblingId).ifPresent(ordersToCancel::add);
            }
        }

        List<Order> cancelledOrders = new ArrayList<>();
        for (Order o : ordersToCancel) {
            if (o.getStatus() == OrderStatus.PENDING_PAYMENT) {
                o.setStatus(OrderStatus.CANCELLED);
                o.setCancelledAt(now);
                o.setUpdatedAt(now);
                appendOrderNote(o, cancelNote);
                restoreOrderInventory(o);
                releaseOrderLevelVouchers(o, now);
                orderRepository.save(o);
                cancelledOrders.add(o);
            }
        }

        releasePlatformVouchersForPayment(payment.getId(), now);

        payment.setStatus(PaymentStatus.CANCELLED);
        payment.setUpdatedAt(now);
        paymentRepository.save(payment);
        log.info("Cancelled unpaid VNPAY payment cluster {} ({} orders)", payment.getId(), cancelledOrders.size());

        return cancelledOrders;
    }

    private void releaseOrderLevelVouchers(Order order, LocalDateTime now) {
        List<VoucherRedemption> orderRedemptions = voucherRedemptionRepository.findByOrderId(order.getId());
        if (orderRedemptions != null && !orderRedemptions.isEmpty()) {
            releaseRedemptionList(orderRedemptions, now);
        }
    }

    private void releasePlatformVouchersForPayment(UUID paymentId, LocalDateTime now) {
        List<VoucherRedemption> paymentRedemptions = voucherRedemptionRepository.findByPaymentId(paymentId);
        if (paymentRedemptions != null && !paymentRedemptions.isEmpty()) {
            List<VoucherRedemption> platformOnly = paymentRedemptions.stream()
                    .filter(vr -> vr.getOrderId() == null)
                    .toList();
            if (!platformOnly.isEmpty()) {
                releaseRedemptionList(platformOnly, now);
            }
        }
    }

    public void appendOrderNote(Order order, String extraNote) {
        if (extraNote == null || extraNote.isBlank()) {
            return;
        }
        String existingNote = order.getNote();
        String combined = (existingNote != null && !existingNote.isBlank())
                ? existingNote + " | " + extraNote
                : extraNote;
        order.setNote(combined.length() > 500 ? combined.substring(0, 500) : combined);
    }

    private boolean areAllSiblingsCancelled(UUID paymentId, UUID currentOrderId) {
        List<Order> siblings = orderRepository.findByPaymentId(paymentId);
        return siblings == null || siblings.isEmpty() || siblings.stream()
                .allMatch(o -> Objects.equals(o.getId(), currentOrderId) || o.getStatus() == OrderStatus.CANCELLED);
    }

    private void releaseRedemptionList(List<VoucherRedemption> redemptions, LocalDateTime now) {
        List<UUID> voucherIds = redemptions.stream()
                .filter(vr -> vr.getStatus() == VoucherRedemptionStatus.RESERVED || vr.getStatus() == VoucherRedemptionStatus.REDEEMED)
                .map(vr -> vr.getVoucher() != null ? vr.getVoucher().getId() : null)
                .filter(Objects::nonNull)
                .distinct()
                .sorted()
                .toList();

        Map<UUID, Voucher> voucherMap = Collections.emptyMap();
        if (!voucherIds.isEmpty()) {
            List<Voucher> lockedVouchers = voucherRepository.findAllWithShopByIdInForUpdate(voucherIds);
            voucherMap = lockedVouchers.stream().collect(Collectors.toMap(Voucher::getId, v -> v));
        }

        for (VoucherRedemption vr : redemptions) {
            if (vr.getStatus() == VoucherRedemptionStatus.RESERVED || vr.getStatus() == VoucherRedemptionStatus.REDEEMED) {
                Voucher voucher = vr.getVoucher() != null ? voucherMap.get(vr.getVoucher().getId()) : null;
                if (voucher == null) {
                    voucher = vr.getVoucher();
                }
                if (voucher != null) {
                    if (vr.getStatus() == VoucherRedemptionStatus.REDEEMED && voucher.getUsedCount() != null && voucher.getUsedCount() > 0) {
                        voucher.setUsedCount(voucher.getUsedCount() - 1);
                    } else if (vr.getStatus() == VoucherRedemptionStatus.RESERVED && voucher.getReservedCount() != null && voucher.getReservedCount() > 0) {
                        voucher.setReservedCount(voucher.getReservedCount() - 1);
                    }
                    voucher.setUpdatedAt(now);
                    voucherRepository.save(voucher);
                }
                vr.setStatus(VoucherRedemptionStatus.RELEASED);
                vr.setReleasedAt(now);
                vr.setUpdatedAt(now);
                voucherRedemptionRepository.save(vr);
            }
        }
    }
}
