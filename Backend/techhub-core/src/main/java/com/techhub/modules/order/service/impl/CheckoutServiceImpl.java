package com.techhub.modules.order.service.impl;
 
import com.techhub.exception.BusinessException;
import com.techhub.exception.ErrorCode;
import com.techhub.modules.notification.enums.NotificationType;
import com.techhub.modules.notification.service.NotificationDispatcher;
import com.techhub.modules.order.dto.request.CheckoutPreviewRequest;
import com.techhub.modules.order.dto.request.PlaceOrderRequest;
import com.techhub.modules.shop.dto.request.ShopOrderRequest;
import com.techhub.modules.order.service.CheckoutService;
import com.techhub.modules.cart.dto.response.AppliedVoucherPreviewResponse;
import com.techhub.modules.cart.dto.response.CartItemPreviewResponse;
import com.techhub.modules.cart.dto.response.ShopCartPreviewGroupResponse;
import com.techhub.modules.cart.service.OrderPricingEngine;
import com.techhub.modules.cart.service.PricingCalculationResult;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.techhub.common.PurchaseEligibilityGatekeeper;
import com.techhub.common.VNPayUtils;
import com.techhub.modules.payment.service.VNPayService;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;
import com.techhub.modules.order.dto.response.CheckoutPreviewResponse;
import com.techhub.modules.order.dto.response.OrderSummaryResponse;
import com.techhub.modules.order.dto.response.PlaceOrderResponse;
import com.techhub.modules.user.dto.response.AddressResponse;
import com.techhub.modules.order.enums.OrderStatus;
import com.techhub.modules.payment.enums.PaymentMethod;
import com.techhub.modules.payment.enums.PaymentStatus;
import com.techhub.modules.payment.enums.VNPayBankCode;
import com.techhub.modules.product.enums.ProductApprovalStatus;
import com.techhub.modules.product.enums.ProductVariantStatus;
import com.techhub.modules.product.enums.ProductVisibilityStatus;
import com.techhub.modules.shop.enums.ShopStatus;
import com.techhub.modules.user.enums.UserStatus;
import com.techhub.modules.voucher.enums.DiscountType;
import com.techhub.modules.voucher.enums.VoucherAppliesTo;
import com.techhub.modules.voucher.enums.VoucherRedemptionStatus;
import com.techhub.modules.voucher.enums.VoucherType;
import com.techhub.modules.cart.entity.CartItem;
import com.techhub.modules.cart.repository.CartItemRepository;
import com.techhub.modules.order.entity.Order;
import com.techhub.modules.order.entity.OrderItem;
import com.techhub.modules.order.repository.OrderItemRepository;
import com.techhub.modules.order.repository.OrderRepository;
import com.techhub.modules.payment.entity.Payment;
import com.techhub.modules.payment.enums.PaymentInfoStatus;
import com.techhub.modules.payment.repository.PaymentRepository;
import com.techhub.modules.user.entity.UserPaymentInfo;
import com.techhub.modules.user.repository.UserPaymentInfoRepository;
import com.techhub.modules.product.entity.Product;
import com.techhub.modules.product.entity.ProductImage;
import com.techhub.modules.product.entity.ProductVariant;
import com.techhub.modules.product.repository.ProductImageRepository;
import com.techhub.modules.product.repository.ProductVariantRepository;
import com.techhub.modules.shipping.entity.ShippingOption;
import com.techhub.modules.shipping.repository.ShippingOptionRepository;
import com.techhub.modules.shop.entity.Shop;
import com.techhub.modules.user.entity.Address;
import com.techhub.modules.user.entity.User;
import com.techhub.modules.user.repository.AddressRepository;
import com.techhub.modules.user.repository.UserRepository;
import com.techhub.modules.voucher.entity.Voucher;
import com.techhub.modules.voucher.entity.VoucherRedemption;
import com.techhub.modules.voucher.repository.VoucherRedemptionRepository;
import com.techhub.modules.voucher.repository.VoucherRepository;
import com.techhub.modules.policy.service.PlatformPolicyProvider;

@Slf4j
@Service
@RequiredArgsConstructor
public class CheckoutServiceImpl implements CheckoutService {

    private static final BigDecimal DEFAULT_PLATFORM_SHIPPING_FEE = BigDecimal.valueOf(30000).setScale(2, RoundingMode.HALF_UP);
    private static final DateTimeFormatter DATE_FORMATTER = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    private final UserRepository userRepository;
    private final AddressRepository addressRepository;
    private final CartItemRepository cartItemRepository;
    private final ProductImageRepository productImageRepository;
    private final ShippingOptionRepository shippingOptionRepository;
    private final VoucherRepository voucherRepository;
    private final VoucherRedemptionRepository voucherRedemptionRepository;
    private final ProductVariantRepository productVariantRepository;
    private final PaymentRepository paymentRepository;
    private final UserPaymentInfoRepository userPaymentInfoRepository;
    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final VNPayService vnPayService;
    private final NotificationDispatcher notificationDispatcher;
    private final PlatformPolicyProvider platformPolicyProvider;
    private final OrderPricingEngine orderPricingEngine;
    private final PurchaseEligibilityGatekeeper purchaseEligibilityGatekeeper;

    @jakarta.persistence.PersistenceContext
    private jakarta.persistence.EntityManager entityManager;

    @Override
    @Transactional(readOnly = true)
    public CheckoutPreviewResponse previewCheckout(UUID userId, CheckoutPreviewRequest request) {
        log.info("Calculating checkout preview for user: {}", userId);

        // 1. Validate Input
        if (request == null) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_DATA);
        }
        List<UUID> uniqueItemIds = validateAndExtractUniqueCartItemIds(request.selectedCartItemIds());

        // 2. Validate Buyer Security & Account Status (BR-11D)
        validateAndGetActiveBuyer(userId);

        // 3. Resolve Delivery Address & IDOR Protection (BR-05, BR-11F)
        AddressResponse deliveryAddress = null;
        if (request.addressId() != null) {
            Address address = addressRepository.findByIdAndUserIdAndShopIdIsNull(request.addressId(), userId)
                    .orElseThrow(() -> new BusinessException(ErrorCode.ADDRESS_NOT_FOUND));
            deliveryAddress = AddressResponse.from(address);
        } else {
            Optional<Address> defaultAddressOpt = addressRepository.findDefaultAddressByUserId(userId);
            if (defaultAddressOpt.isPresent()) {
                deliveryAddress = AddressResponse.from(defaultAddressOpt.get());
            }
        }

        // 4. Batch Fetch CartItems with deep details via @EntityGraph (BR-11F, Zero N+1 Query)
        List<CartItem> items = cartItemRepository.findByUserIdAndIdInWithDetails(userId, uniqueItemIds);
        if (items.size() != uniqueItemIds.size()) {
            log.warn("Cart item mismatch for user {}: requested {}, found {}", userId, uniqueItemIds.size(), items.size());
            throw new BusinessException(ErrorCode.CART_ITEM_NOT_FOUND);
        }

        // 5. Gatekeeper Live Checks (BR-11C, BR-11E, BR-11G, BR-12B)
        orderPricingEngine.validateCartItemsGatekeeper(userId, items);

        // 6. Shared Pricing, Shipping & Voucher Calculation (BR-13, BR-14, BR-16, BR-16C, BR-16E)
        PricingCalculationResult calc = orderPricingEngine.calculate(
                userId,
                items,
                request.shopVoucherIds(),
                request.platformVoucherId(),
                request.platformShippingVoucherId()
        );

        List<String> availablePaymentMethods = List.of("COD", "VNPAY", "VNPAY_TOKEN");

        return new CheckoutPreviewResponse(
                deliveryAddress,
                calc.totalProductAmount(),
                calc.totalShippingFee(),
                calc.totalShopDiscountAmount(),
                calc.totalPlatformDiscountAmount(),
                calc.totalSavedAmount(),
                calc.finalProductAmount(),
                calc.finalShippingFee(),
                calc.finalTotalAmount(),
                calc.totalSelectedItems(),
                calc.shops(),
                availablePaymentMethods,
                calc.warnings()
        );
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public PlaceOrderResponse placeOrder(UUID userId, PlaceOrderRequest request) {
        log.info("Processing placeOrder for user: {}", userId);

        // 0. Idempotency Check (Defense against double-click / network retry)
        if (request != null && request.idempotencyKey() != null && !request.idempotencyKey().isBlank()) {
            Optional<Payment> existingPaymentOpt = paymentRepository.findByIdempotencyKey(request.idempotencyKey());
            if (existingPaymentOpt.isPresent()) {
                Payment existingPayment = existingPaymentOpt.get();
                if (existingPayment.getUser() != null && !existingPayment.getUser().getId().equals(userId)) {
                    log.warn("IDOR attempt: User {} attempted to access payment {} with idempotencyKey {}",
                            userId, existingPayment.getId(), request.idempotencyKey());
                    throw new BusinessException(ErrorCode.ACCESS_DENIED);
                }
                List<Order> existingOrders = orderRepository.findByPaymentId(existingPayment.getId());
                if (!existingOrders.isEmpty()) {
                    log.info("Idempotent request detected for key {}. Returning existing order summary.", request.idempotencyKey());
                    List<OrderSummaryResponse> orderSummaries = existingOrders.stream()
                            .map(o -> new OrderSummaryResponse(
                                    o.getId(),
                                    o.getOrderNumber(),
                                    o.getShop().getId(),
                                    o.getShop().getName(),
                                    o.getStatus(),
                                    o.getTotalAmount(),
                                    o.getShippingFee(),
                                    o.getItems() != null ? o.getItems().stream().mapToInt(OrderItem::getQuantity).sum() : 0
                            )).toList();
                    String paymentUrl = (existingPayment.getPaymentMethod() == PaymentMethod.VNPAY && existingPayment.getStatus() == PaymentStatus.PENDING)
                            ? vnPayService.createPaymentUrl(existingPayment, existingPayment.getBankCode(), resolveClientIp())
                            : null;
                    return new PlaceOrderResponse(
                            existingPayment.getId(),
                            existingPayment.getPaymentMethod(),
                            existingPayment.getStatus(),
                            existingPayment.getAmount(),
                            existingOrders.size(),
                            orderSummaries,
                            paymentUrl,
                            existingPayment.getBankCode(),
                            existingPayment.getCreatedAt() != null ? existingPayment.getCreatedAt() : LocalDateTime.now()
                    );
                }
            }
        }

        // 1. Validate Input (Gate 1)
        if (request == null || request.addressId() == null || request.paymentMethod() == null
                || request.shopOrders() == null || request.shopOrders().isEmpty()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_DATA);
        }

        if (request.bankCode() != null && !request.bankCode().isBlank() && !VNPayBankCode.isValid(request.bankCode())) {
            throw new BusinessException(ErrorCode.INVALID_BANK_CODE);
        }

        List<UUID> uniqueItemIds = validateAndExtractUniqueCartItemIds(request.selectedCartItemIds());

        // 2. Validate Buyer Security & Account Status (Gate 2 - BR-11D)
        User user = validateAndGetActiveBuyer(userId);

        // 3. Resolve Delivery Address & IDOR Protection (Gate 3 - BR-05, BR-11F)
        Address address = addressRepository.findByIdAndUserIdAndShopIdIsNull(request.addressId(), userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.ADDRESS_NOT_FOUND));

        String addressSnapshotJson = buildAddressSnapshotJson(address);

        // 4. Batch Fetch CartItems with deep details via @EntityGraph (Gate 4 - BR-11F, Zero N+1 Query)
        List<CartItem> items = cartItemRepository.findByUserIdAndIdInWithDetails(userId, uniqueItemIds);
        if (items.size() != uniqueItemIds.size()) {
            log.warn("Cart item mismatch for user {}: requested {}, found {}", userId, uniqueItemIds.size(), items.size());
            throw new BusinessException(ErrorCode.CART_ITEM_NOT_FOUND);
        }

        for (CartItem item : items) {
            purchaseEligibilityGatekeeper.validateOrThrow(userId, item.getProduct(), item.getProductVariant());
            if (item.getQuantity() <= 0 || item.getQuantity() > 999) {
                throw new BusinessException(ErrorCode.INVALID_QUANTITY);
            }
        }

        // 5. Pessimistic Locking & Deadlock Prevention (Gate 5 - SELECT ... FOR UPDATE ORDER BY id ASC)
        List<UUID> sortedVariantIds = items.stream()
                .map(ci -> ci.getProductVariant().getId())
                .distinct()
                .sorted()
                .toList();

        List<ProductVariant> lockedVariants = productVariantRepository.findAllByIdInForUpdate(sortedVariantIds);
        if (entityManager != null) {
            // Refresh after acquiring FOR UPDATE so Hibernate L1 cache from CartItem @EntityGraph never serves stale stock
            lockedVariants.forEach(entityManager::refresh);
        }
        Map<UUID, ProductVariant> lockedVariantsMap = lockedVariants.stream()
                .collect(Collectors.toMap(ProductVariant::getId, v -> v));

        Map<UUID, Integer> requiredQtyMap = new HashMap<>();
        for (CartItem item : items) {
            UUID vId = item.getProductVariant().getId();
            requiredQtyMap.put(vId, requiredQtyMap.getOrDefault(vId, 0) + item.getQuantity());
        }

        for (Map.Entry<UUID, Integer> entry : requiredQtyMap.entrySet()) {
            ProductVariant lockedVar = lockedVariantsMap.get(entry.getKey());
            if (lockedVar == null || lockedVar.getStockQuantity() < entry.getValue()) {
                throw new BusinessException(ErrorCode.INSUFFICIENT_STOCK);
            }
        }

        // Deduct inventory
        for (Map.Entry<UUID, Integer> entry : requiredQtyMap.entrySet()) {
            ProductVariant lockedVar = lockedVariantsMap.get(entry.getKey());
            lockedVar.setStockQuantity(lockedVar.getStockQuantity() - entry.getValue());
        }
        productVariantRepository.saveAll(lockedVariants);

        // 6. Map ShopOrderRequest & CartItems for fast lookup
        Map<UUID, CartItem> cartItemById = items.stream()
                .collect(Collectors.toMap(CartItem::getId, ci -> ci));

        Map<UUID, ShopOrderRequest> shopOrderReqMap = request.shopOrders().stream()
                .filter(so -> so != null && so.shopId() != null)
                .collect(Collectors.toMap(ShopOrderRequest::shopId, so -> so, (existing, replacement) -> existing));

        // 7. Batch Fetch & Lock Vouchers (Gate 6 - BR-16F)
        List<UUID> requestedShopVoucherIds = new ArrayList<>();
        List<UUID> allRequestedVoucherIds = new ArrayList<>();
        for (ShopOrderRequest sor : request.shopOrders()) {
            if (sor != null && sor.shopVoucherIds() != null) {
                for (UUID vId : sor.shopVoucherIds()) {
                    if (vId != null) {
                        requestedShopVoucherIds.add(vId);
                        allRequestedVoucherIds.add(vId);
                    }
                }
            }
        }
        if (request.platformVoucherId() != null) {
            allRequestedVoucherIds.add(request.platformVoucherId());
        }
        if (request.platformShippingVoucherId() != null) {
            allRequestedVoucherIds.add(request.platformShippingVoucherId());
        }
        List<UUID> uniqueVoucherIds = allRequestedVoucherIds.stream().distinct().sorted().toList();

        Map<UUID, Voucher> voucherMap = new HashMap<>();
        if (!uniqueVoucherIds.isEmpty()) {
            List<Voucher> fetchedVouchers = voucherRepository.findAllWithShopByIdInForUpdate(uniqueVoucherIds);
            for (Voucher v : fetchedVouchers) {
                voucherMap.put(v.getId(), v);
            }
            if (voucherMap.size() != uniqueVoucherIds.size()) {
                throw new BusinessException(ErrorCode.VOUCHER_NOT_FOUND);
            }
        }

        // Verify each requested shop voucher belongs to the shop specified in ShopOrderRequest
        for (ShopOrderRequest sor : request.shopOrders()) {
            if (sor != null && sor.shopId() != null && sor.shopVoucherIds() != null) {
                for (UUID vId : sor.shopVoucherIds()) {
                    if (vId == null) continue;
                    Voucher v = voucherMap.get(vId);
                    if (v == null) {
                        throw new BusinessException(ErrorCode.VOUCHER_NOT_FOUND);
                    }
                    if (v.getType() != VoucherType.SHOP || v.getShop() == null || !v.getShop().getId().equals(sor.shopId())) {
                        throw new BusinessException(ErrorCode.VOUCHER_SHOP_MISMATCH);
                    }
                }
            }
        }

        Map<UUID, Long> userVoucherUsageMap = new HashMap<>();
        if (!uniqueVoucherIds.isEmpty()) {
            List<Object[]> usageRows = voucherRedemptionRepository.countByUserIdAndVoucherIdInAndStatusIn(
                    userId,
                    uniqueVoucherIds,
                    List.of(VoucherRedemptionStatus.RESERVED, VoucherRedemptionStatus.REDEEMED)
            );
            for (Object[] row : usageRows) {
                UUID vId = (UUID) row[0];
                long count = (row[1] instanceof Number n) ? n.longValue() : 0L;
                userVoucherUsageMap.put(vId, count);
            }
        }

        LocalDateTime now = LocalDateTime.now();

        // 8. Shared Strict Pricing, Shipping, Voucher & Two-Tier Pro-Rata Calculation via OrderPricingEngine
        PricingCalculationResult calc = orderPricingEngine.calculateStrict(
                userId,
                items,
                requestedShopVoucherIds,
                request.platformVoucherId(),
                request.platformShippingVoucherId(),
                voucherMap,
                userVoucherUsageMap
        );

        BigDecimal finalTotalAmount = calc.finalTotalAmount();
        BigDecimal commissionRate = platformPolicyProvider.getPlatformCommissionRate();
        BigDecimal commissionRateSnapshot = commissionRate.multiply(BigDecimal.valueOf(100)).setScale(2, RoundingMode.HALF_UP);

        // 9. Create Unified Payment Session
        PaymentStatus initialPaymentStatus = (finalTotalAmount.compareTo(BigDecimal.ZERO) == 0)
                ? PaymentStatus.PAID
                : PaymentStatus.PENDING;

        Payment payment = Payment.builder()
                .user(user)
                .paymentMethod(request.paymentMethod())
                .bankCode(request.bankCode())
                .idempotencyKey(request.idempotencyKey() != null && !request.idempotencyKey().isBlank() ? request.idempotencyKey() : null)
                .status(initialPaymentStatus)
                .amount(finalTotalAmount)
                .refundedAmount(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP))
                .build();
        payment = paymentRepository.save(payment);

        // 10. Create N Orders & OrderItems (BR-13)
        OrderStatus orderStatus = (request.paymentMethod() == PaymentMethod.COD || finalTotalAmount.compareTo(BigDecimal.ZERO) == 0)
                ? OrderStatus.PENDING_CONFIRMATION
                : OrderStatus.PENDING_PAYMENT;

        List<Order> createdOrders = new ArrayList<>();
        List<OrderSummaryResponse> orderSummaries = new ArrayList<>();
        Map<UUID, List<AppliedVoucherPreviewResponse>> appliedShopVouchersByShopId = new HashMap<>();

        for (ShopCartPreviewGroupResponse shopGroup : calc.shops()) {
            UUID sId = shopGroup.shopId();
            List<CartItemPreviewResponse> itemPreviews = shopGroup.items();
            Shop shop = cartItemById.get(itemPreviews.get(0).cartItemId()).getProduct().getShop();
            ShopOrderRequest sor = shopOrderReqMap.get(sId);

            BigDecimal orderTotalCommission = BigDecimal.ZERO;
            List<OrderItem> orderItems = new ArrayList<>(itemPreviews.size());
            // BR-14: Commission is calculated on net product revenue after Shop Product Voucher only (excluding Platform Voucher).
            Map<UUID, BigDecimal> shopItemDiscountMap = orderPricingEngine.calculateItemShopDiscounts(
                    itemPreviews,
                    shopGroup.shopSubtotal(),
                    shopGroup.shopProductDiscount()
            );

            for (CartItemPreviewResponse itemPreview : itemPreviews) {
                CartItem ci = cartItemById.get(itemPreview.cartItemId());
                BigDecimal finalSubtotal = itemPreview.finalItemSubtotal();
                BigDecimal shopItemDiscount = shopItemDiscountMap.getOrDefault(
                        itemPreview.cartItemId(),
                        BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP)
                );
                BigDecimal commissionBase = itemPreview.originalSubtotal()
                        .subtract(shopItemDiscount)
                        .max(BigDecimal.ZERO);
                BigDecimal commissionAmount = commissionBase.multiply(commissionRate).setScale(2, RoundingMode.HALF_UP);
                orderTotalCommission = orderTotalCommission.add(commissionAmount);

                orderItems.add(OrderItem.builder()
                        .productVariant(ci.getProductVariant())
                        .productNameSnapshot(ci.getProduct().getName())
                        .variantNameSnapshot(ci.getProductVariant().getVariantName() != null ? ci.getProductVariant().getVariantName() : ci.getProductVariant().getSku())
                        .skuSnapshot(ci.getProductVariant().getSku())
                        .imageUrlSnapshot(itemPreview.imageUrl())
                        .originalPrice(itemPreview.originalPrice())
                        .quantity(itemPreview.quantity())
                        .itemDiscountAmount(itemPreview.itemDiscountAmount())
                        .discountedUnitPrice(itemPreview.discountedUnitPrice())
                        .finalSubtotal(finalSubtotal)
                        .commissionRateSnapshot(commissionRateSnapshot)
                        .commissionAmount(commissionAmount)
                        .build());
            }

            BigDecimal orderSellerEarnings = shopGroup.shopSubtotal()
                    .subtract(shopGroup.shopProductDiscount())
                    .subtract(shopGroup.shopShippingDiscount())
                    .subtract(orderTotalCommission)
                    .setScale(2, RoundingMode.HALF_UP);

            BigDecimal platformDiscountAmount = shopGroup.allocatedPlatformProductDiscount()
                    .add(shopGroup.allocatedPlatformShippingDiscount())
                    .setScale(2, RoundingMode.HALF_UP);

            String orderNumber = "ORD-" + LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMdd"))
                    + "-" + UUID.randomUUID().toString().replace("-", "").substring(0, 10).toUpperCase();

            Order order = Order.builder()
                    .orderNumber(orderNumber)
                    .user(user)
                    .shop(shop)
                    .payment(payment)
                    .status(orderStatus)
                    .deliveryAddressSnapshot(addressSnapshotJson)
                    .totalProductAmount(shopGroup.shopSubtotal())
                    .shippingFee(shopGroup.shippingFee())
                    .shopDiscountAmount(shopGroup.shopProductDiscount().add(shopGroup.shopShippingDiscount()).setScale(2, RoundingMode.HALF_UP))
                    .platformDiscountAmount(platformDiscountAmount)
                    .totalAmount(shopGroup.shopFinalAmount())
                    .totalCommission(orderTotalCommission)
                    .totalSellerEarnings(orderSellerEarnings)
                    .note(sor != null ? sor.note() : null)
                    .build();

            order = orderRepository.save(order);

            for (OrderItem oi : orderItems) {
                oi.setOrder(order);
            }
            orderItemRepository.saveAll(orderItems);

            createdOrders.add(order);
            appliedShopVouchersByShopId.put(sId, shopGroup.appliedShopVouchers());
            orderSummaries.add(new OrderSummaryResponse(
                    order.getId(),
                    order.getOrderNumber(),
                    shop.getId(),
                    shop.getName(),
                    order.getStatus(),
                    order.getTotalAmount(),
                    order.getShippingFee(),
                    orderItems.stream().mapToInt(OrderItem::getQuantity).sum()
            ));
        }

        // 11. Record Voucher Redemptions & Update Usage Counts (BR-16B)
        VoucherRedemptionStatus redemptionStatus = (request.paymentMethod() == PaymentMethod.COD || finalTotalAmount.compareTo(BigDecimal.ZERO) == 0)
                ? VoucherRedemptionStatus.REDEEMED
                : VoucherRedemptionStatus.RESERVED;

        List<VoucherRedemption> redemptions = new ArrayList<>();
        Set<Voucher> vouchersToUpdate = new HashSet<>();

        for (Order order : createdOrders) {
            List<AppliedVoucherPreviewResponse> shopAppliedVouchers = appliedShopVouchersByShopId.getOrDefault(order.getShop().getId(), List.of());
            for (AppliedVoucherPreviewResponse av : shopAppliedVouchers) {
                Voucher v = voucherMap.get(av.voucherId());
                if (v != null) {
                    redemptions.add(VoucherRedemption.builder()
                            .voucher(v)
                            .user(user)
                            .paymentId(payment.getId())
                            .orderId(order.getId())
                            .voucherCode(v.getCode())
                            .discountAmount(av.discountAmount())
                            .status(redemptionStatus)
                            .redeemedAt(redemptionStatus == VoucherRedemptionStatus.REDEEMED ? now : null)
                            .reservedAt(redemptionStatus == VoucherRedemptionStatus.RESERVED ? now : null)
                            .build());
                    vouchersToUpdate.add(v);
                }
            }
        }

        if (request.platformVoucherId() != null && voucherMap.containsKey(request.platformVoucherId())) {
            Voucher appliedPlatformProductVoucher = voucherMap.get(request.platformVoucherId());
            BigDecimal totalPlatformProductDiscount = calc.shops().stream()
                    .map(ShopCartPreviewGroupResponse::allocatedPlatformProductDiscount)
                    .reduce(BigDecimal.ZERO, BigDecimal::add)
                    .setScale(2, RoundingMode.HALF_UP);
            redemptions.add(VoucherRedemption.builder()
                    .voucher(appliedPlatformProductVoucher)
                    .user(user)
                    .paymentId(payment.getId())
                    .orderId(null)
                    .voucherCode(appliedPlatformProductVoucher.getCode())
                    .discountAmount(totalPlatformProductDiscount)
                    .status(redemptionStatus)
                    .redeemedAt(redemptionStatus == VoucherRedemptionStatus.REDEEMED ? now : null)
                    .reservedAt(redemptionStatus == VoucherRedemptionStatus.RESERVED ? now : null)
                    .build());
            vouchersToUpdate.add(appliedPlatformProductVoucher);
        }

        if (request.platformShippingVoucherId() != null && voucherMap.containsKey(request.platformShippingVoucherId())) {
            Voucher appliedPlatformShippingVoucher = voucherMap.get(request.platformShippingVoucherId());
            BigDecimal totalPlatformShippingDiscount = calc.shops().stream()
                    .map(ShopCartPreviewGroupResponse::allocatedPlatformShippingDiscount)
                    .reduce(BigDecimal.ZERO, BigDecimal::add)
                    .setScale(2, RoundingMode.HALF_UP);
            redemptions.add(VoucherRedemption.builder()
                    .voucher(appliedPlatformShippingVoucher)
                    .user(user)
                    .paymentId(payment.getId())
                    .orderId(null)
                    .voucherCode(appliedPlatformShippingVoucher.getCode())
                    .discountAmount(totalPlatformShippingDiscount)
                    .status(redemptionStatus)
                    .redeemedAt(redemptionStatus == VoucherRedemptionStatus.REDEEMED ? now : null)
                    .reservedAt(redemptionStatus == VoucherRedemptionStatus.RESERVED ? now : null)
                    .build());
            vouchersToUpdate.add(appliedPlatformShippingVoucher);
        }

        if (!redemptions.isEmpty()) {
            voucherRedemptionRepository.saveAll(redemptions);
        }

        for (Voucher v : vouchersToUpdate) {
            if (redemptionStatus == VoucherRedemptionStatus.REDEEMED) {
                v.setUsedCount((v.getUsedCount() != null ? v.getUsedCount() : 0) + 1);
            } else {
                v.setReservedCount((v.getReservedCount() != null ? v.getReservedCount() : 0) + 1);
            }
        }
        if (!vouchersToUpdate.isEmpty()) {
            voucherRepository.saveAll(vouchersToUpdate);
        }

        // 17. Cart Cleanup (BR-11F)
        if (items.get(0).getCart() != null) {
            UUID cartId = items.get(0).getCart().getId();
            cartItemRepository.deleteByCartIdAndIdIn(cartId, uniqueItemIds);
        }

        // 18. Build PlaceOrderResponse & Handle 1-Click Token Pay
        String paymentUrl = null;
        if (request.paymentMethod() == PaymentMethod.VNPAY && finalTotalAmount.compareTo(BigDecimal.ZERO) > 0) {
            paymentUrl = vnPayService.createPaymentUrl(payment, request.bankCode(), resolveClientIp());
        } else if (request.paymentMethod() == PaymentMethod.VNPAY_TOKEN && finalTotalAmount.compareTo(BigDecimal.ZERO) > 0) {
            UserPaymentInfo paymentInfo;
            if (request.paymentInfoId() != null) {
                paymentInfo = userPaymentInfoRepository.findByIdAndUserIdAndStatus(request.paymentInfoId(), user.getId(), PaymentInfoStatus.ACTIVE)
                        .orElseThrow(() -> new BusinessException(ErrorCode.PAYMENT_INFO_NOT_FOUND));
            } else {
                paymentInfo = userPaymentInfoRepository.findByUserIdAndStatusOrderByIsDefaultDescCreatedAtDesc(user.getId(), PaymentInfoStatus.ACTIVE)
                        .stream().findFirst()
                        .orElseThrow(() -> new BusinessException(ErrorCode.PAYMENT_INFO_NOT_FOUND));
            }

            vnPayService.executeTokenPay(payment, paymentInfo.getVnpToken(), resolveClientIp());

            // Advance orders to PENDING_CONFIRMATION since payment is PAID
            for (Order o : createdOrders) {
                o.setStatus(OrderStatus.PENDING_CONFIRMATION);
                o.setUpdatedAt(now);
            }
            orderRepository.saveAll(createdOrders);
        }

        // 19. Auto-trigger Notifications for confirmed orders (COD or VNPAY_TOKEN)
        if (request.paymentMethod() == PaymentMethod.COD || request.paymentMethod() == PaymentMethod.VNPAY_TOKEN) {
            for (Order o : createdOrders) {
                // Notify Buyer
                notificationDispatcher.dispatch(
                        user.getId(),
                        NotificationType.ORDER,
                        "Đặt hàng thành công",
                        "Đơn hàng #" + o.getOrderNumber() + " của bạn đã được tiếp nhận và đang chờ shop xác nhận.",
                        "ORDER",
                        o.getId()
                );

                // Notify Seller
                if (o.getShop() != null && o.getShop().getSeller() != null && o.getShop().getSeller().getUser() != null) {
                    notificationDispatcher.dispatch(
                            o.getShop().getSeller().getUser().getId(),
                            NotificationType.ORDER,
                            "Bạn có đơn hàng mới!",
                            "Shop có đơn hàng mới #" + o.getOrderNumber() + " với giá trị " + o.getTotalAmount() + "đ. Vui lòng kiểm tra và xác nhận đơn.",
                            "ORDER",
                            o.getId()
                    );
                }
            }
        }

        return new PlaceOrderResponse(
                payment.getId(),
                payment.getPaymentMethod(),
                payment.getStatus(),
                finalTotalAmount,
                createdOrders.size(),
                orderSummaries,
                paymentUrl,
                payment.getBankCode(),
                payment.getCreatedAt() != null ? payment.getCreatedAt() : now
        );
    }

    private List<UUID> validateAndExtractUniqueCartItemIds(List<UUID> selectedCartItemIds) {
        if (selectedCartItemIds == null || selectedCartItemIds.isEmpty()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_DATA);
        }
        List<UUID> uniqueItemIds = selectedCartItemIds.stream()
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        if (uniqueItemIds.isEmpty()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_DATA);
        }
        if (uniqueItemIds.size() > 50) {
            throw new BusinessException(ErrorCode.CART_LIMIT_EXCEEDED);
        }
        return uniqueItemIds;
    }

    private User validateAndGetActiveBuyer(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.USER_NOT_FOUND));

        if (user.getStatus() == UserStatus.BANNED) {
            throw new BusinessException(ErrorCode.ACCOUNT_BANNED);
        }
        if (user.getStatus() == UserStatus.SUSPENDED) {
            throw new BusinessException(ErrorCode.ACCOUNT_SUSPENDED);
        }
        if (user.getStatus() == UserStatus.DELETED) {
            throw new BusinessException(ErrorCode.ACCOUNT_DELETED);
        }
        if (!user.isEmailVerified()) {
            throw new BusinessException(ErrorCode.ACCOUNT_NOT_VERIFIED);
        }
        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new BusinessException(ErrorCode.ACCOUNT_LOCKED);
        }

        return user;
    }

    private BigDecimal calculateVoucherDiscount(Voucher v, BigDecimal baseAmount) {
        if (v == null || baseAmount == null || baseAmount.compareTo(BigDecimal.ZERO) <= 0) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
        BigDecimal discount;
        if (v.getDiscountType() == DiscountType.FIXED_AMOUNT) {
            discount = v.getDiscountValue().min(baseAmount);
        } else { // PERCENTAGE
            BigDecimal raw = baseAmount.multiply(v.getDiscountValue())
                    .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
            if (v.getMaxDiscountAmount() != null) {
                raw = raw.min(v.getMaxDiscountAmount());
            }
            discount = raw.min(baseAmount);
        }
        return discount.setScale(2, RoundingMode.HALF_UP);
    }

    private String buildAddressSnapshotJson(Address a) {
        return String.format(
                "{\"id\":\"%s\",\"recipientName\":\"%s\",\"phoneNumber\":\"%s\",\"streetAddress\":\"%s\",\"ward\":\"%s\",\"district\":\"%s\",\"provinceCity\":\"%s\",\"isDefault\":%b}",
                a.getId(),
                escapeJson(a.getRecipientName()),
                escapeJson(a.getPhone()),
                escapeJson(a.getStreetAddress()),
                escapeJson(a.getWard()),
                escapeJson(a.getDistrict()),
                escapeJson(a.getProvince()),
                a.isDefault()
        );
    }

    private String escapeJson(String s) {
        if (s == null) return "";
        return s.replace("\\", "\\\\").replace("\"", "\\\"");
    }

    private String resolveClientIp() {
        try {
            RequestAttributes attribs = RequestContextHolder.getRequestAttributes();
            if (attribs instanceof ServletRequestAttributes servletRequestAttributes) {
                return VNPayUtils.getClientIp(servletRequestAttributes.getRequest());
            }
        } catch (Exception e) {
            log.debug("Unable to resolve client IP from RequestContextHolder, falling back to 127.0.0.1: {}", e.getMessage());
        }
        return "127.0.0.1";
    }
}
