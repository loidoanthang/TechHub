package com.techhub.modules.cart.service.pricing;

import com.techhub.exception.BusinessException;
import com.techhub.exception.ErrorCode;
import com.techhub.modules.cart.dto.response.AppliedVoucherPreviewResponse;
import com.techhub.modules.cart.service.pricing.PricingDataLoader.VoucherContext;
import com.techhub.modules.shop.entity.Shop;
import com.techhub.modules.voucher.entity.Voucher;
import com.techhub.modules.voucher.enums.DiscountType;
import com.techhub.modules.voucher.enums.VoucherAppliesTo;
import com.techhub.modules.voucher.enums.VoucherType;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

/**
 * Responsible solely for voucher eligibility validation (7-Step Gatekeeper),
 * shop/platform voucher selection, and discount calculation via DiscountType strategies.
 */
@Component
public class VoucherEvaluator {

    private static final DateTimeFormatter DATE_FORMATTER = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    @FunctionalInterface
    private interface DiscountStrategy {
        BigDecimal compute(Voucher voucher, BigDecimal baseAmount);
    }

    private static final Map<DiscountType, DiscountStrategy> DISCOUNT_STRATEGIES = Map.of(
            DiscountType.FIXED_AMOUNT, (voucher, baseAmount) -> voucher.getDiscountValue().min(baseAmount),
            DiscountType.PERCENTAGE, (voucher, baseAmount) -> {
                BigDecimal raw = baseAmount.multiply(voucher.getDiscountValue())
                        .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
                if (voucher.getMaxDiscountAmount() != null) {
                    raw = raw.min(voucher.getMaxDiscountAmount());
                }
                return raw.min(baseAmount);
            }
    );

    private record PlatformVoucherMessages(
            String notFoundWarning,
            String wrongTypeWarningTemplate,
            String minOrderWarningTemplate
    ) {}

    private static final Map<VoucherAppliesTo, PlatformVoucherMessages> PLATFORM_MESSAGES = Map.of(
            VoucherAppliesTo.PRODUCT, new PlatformVoucherMessages(
                    "Mã giảm giá toàn sàn không tồn tại",
                    "Mã giảm giá toàn sàn %s không phải voucher sản phẩm toàn sàn",
                    "Voucher toàn sàn %s yêu cầu giá trị đơn tối thiểu thêm %s₫"
            ),
            VoucherAppliesTo.SHIPPING_FEE, new PlatformVoucherMessages(
                    "Mã vận chuyển toàn sàn không tồn tại",
                    "Mã vận chuyển toàn sàn %s không phải voucher vận chuyển toàn sàn",
                    "Voucher FreeShip %s yêu cầu tổng tiền hàng tối thiểu thêm %s₫"
            )
    );

    public ShopVoucherSelection selectValidShopVouchers(
            List<UUID> shopVoucherIds,
            Set<UUID> activeShopIds,
            VoucherContext voucherContext,
            LocalDateTime now,
            List<String> warnings,
            boolean strictMode
    ) {
        Map<UUID, Voucher> shopProductVoucherMap = new HashMap<>();
        Map<UUID, Voucher> shopShippingVoucherMap = new HashMap<>();
        if (shopVoucherIds == null || shopVoucherIds.isEmpty()) {
            return new ShopVoucherSelection(shopProductVoucherMap, shopShippingVoucherMap);
        }

        List<UUID> uniqueShopVoucherIds = shopVoucherIds.stream()
                .filter(Objects::nonNull)
                .distinct()
                .toList();

        for (UUID vId : uniqueShopVoucherIds) {
            Voucher sv = voucherContext.candidateVoucherMap().get(vId);
            if (!isShopVoucherEligible(sv, activeShopIds, voucherContext, now, warnings, strictMode)) {
                continue;
            }
            registerShopVoucher(sv, shopProductVoucherMap, shopShippingVoucherMap, warnings, strictMode);
        }

        return new ShopVoucherSelection(shopProductVoucherMap, shopShippingVoucherMap);
    }

    public BigDecimal applyShopVoucher(
            Voucher voucher,
            Shop shop,
            BigDecimal shopSubtotal,
            BigDecimal discountBase,
            List<AppliedVoucherPreviewResponse> appliedVouchers,
            List<String> warnings,
            boolean strictMode
    ) {
        if (voucher == null) {
            return BigDecimal.ZERO;
        }
        BigDecimal minOrder = voucher.getMinOrderAmount() != null ? voucher.getMinOrderAmount() : BigDecimal.ZERO;
        if (shopSubtotal.compareTo(minOrder) < 0) {
            if (strictMode) {
                throw new BusinessException(ErrorCode.VOUCHER_MIN_ORDER_NOT_MET);
            }
            warnings.add("Voucher " + voucher.getCode() + " yêu cầu đơn từ shop " + shop.getName()
                    + " tối thiểu thêm " + formatUpsellAmount(minOrder.subtract(shopSubtotal)) + "₫");
            return BigDecimal.ZERO;
        }
        BigDecimal discount = calculateDiscount(voucher, discountBase);
        appliedVouchers.add(new AppliedVoucherPreviewResponse(
                voucher.getId(),
                voucher.getCode(),
                voucher.getName(),
                discount
        ));
        return discount;
    }

    public BigDecimal evaluatePlatformVoucher(
            UUID voucherId,
            VoucherAppliesTo expectedAppliesTo,
            BigDecimal minOrderBase,
            BigDecimal discountBase,
            VoucherContext voucherContext,
            LocalDateTime now,
            List<String> warnings,
            boolean strictMode
    ) {
        if (voucherId == null) {
            return BigDecimal.ZERO;
        }
        PlatformVoucherMessages messages = PLATFORM_MESSAGES.get(expectedAppliesTo);
        Voucher voucher = voucherContext.candidateVoucherMap().get(voucherId);
        if (voucher == null) {
            if (strictMode) {
                throw new BusinessException(ErrorCode.VOUCHER_NOT_FOUND);
            }
            warnings.add(messages.notFoundWarning());
            return BigDecimal.ZERO;
        }
        if (voucher.getType() != VoucherType.PLATFORM || voucher.getShop() != null || voucher.getAppliesTo() != expectedAppliesTo) {
            if (strictMode) {
                throw new BusinessException(ErrorCode.INVALID_VOUCHER_TYPE);
            }
            warnings.add(String.format(messages.wrongTypeWarningTemplate(), voucher.getCode()));
            return BigDecimal.ZERO;
        }
        if (!isVoucherGatekeeperValid(voucher, now, voucherContext.userVoucherUsageMap(), warnings, strictMode)) {
            return BigDecimal.ZERO;
        }
        BigDecimal minOrder = voucher.getMinOrderAmount() != null ? voucher.getMinOrderAmount() : BigDecimal.ZERO;
        if (minOrderBase.compareTo(minOrder) < 0) {
            if (strictMode) {
                throw new BusinessException(ErrorCode.VOUCHER_MIN_ORDER_NOT_MET);
            }
            warnings.add(String.format(
                    messages.minOrderWarningTemplate(),
                    voucher.getCode(),
                    formatUpsellAmount(minOrder.subtract(minOrderBase))
            ));
            return BigDecimal.ZERO;
        }
        return calculateDiscount(voucher, discountBase);
    }

    public BigDecimal calculateDiscount(Voucher voucher, BigDecimal baseAmount) {
        if (baseAmount.compareTo(BigDecimal.ZERO) <= 0) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
        DiscountStrategy strategy = DISCOUNT_STRATEGIES.getOrDefault(
                voucher.getDiscountType(),
                DISCOUNT_STRATEGIES.get(DiscountType.PERCENTAGE)
        );
        return strategy.compute(voucher, baseAmount).setScale(2, RoundingMode.HALF_UP);
    }

    private boolean isShopVoucherEligible(
            Voucher sv,
            Set<UUID> activeShopIds,
            VoucherContext voucherContext,
            LocalDateTime now,
            List<String> warnings,
            boolean strictMode
    ) {
        if (sv == null) {
            if (strictMode) {
                throw new BusinessException(ErrorCode.VOUCHER_NOT_FOUND);
            }
            warnings.add("Mã giảm giá cửa hàng không tồn tại");
            return false;
        }
        if (sv.getType() != VoucherType.SHOP || sv.getShop() == null) {
            if (strictMode) {
                throw new BusinessException(ErrorCode.VOUCHER_SHOP_MISMATCH);
            }
            warnings.add("Mã giảm giá " + sv.getCode() + " không phải voucher dành cho cửa hàng");
            return false;
        }
        if (!activeShopIds.contains(sv.getShop().getId())) {
            if (strictMode) {
                throw new BusinessException(ErrorCode.VOUCHER_SHOP_MISMATCH);
            }
            warnings.add("Mã giảm giá " + sv.getCode() + " không thuộc gian hàng trong đơn");
            return false;
        }
        return isVoucherGatekeeperValid(sv, now, voucherContext.userVoucherUsageMap(), warnings, strictMode);
    }

    private void registerShopVoucher(
            Voucher sv,
            Map<UUID, Voucher> shopProductVoucherMap,
            Map<UUID, Voucher> shopShippingVoucherMap,
            List<String> warnings,
            boolean strictMode
    ) {
        UUID shopId = sv.getShop().getId();
        if (sv.getAppliesTo() == VoucherAppliesTo.PRODUCT) {
            if (shopProductVoucherMap.containsKey(shopId)) {
                if (strictMode) {
                    throw new BusinessException(ErrorCode.INVALID_INPUT_DATA);
                }
                warnings.add("Shop " + sv.getShop().getName() + " chỉ áp dụng tối đa 1 voucher sản phẩm. Đã bỏ qua mã " + sv.getCode());
            } else {
                shopProductVoucherMap.put(shopId, sv);
            }
        } else if (sv.getAppliesTo() == VoucherAppliesTo.SHIPPING_FEE) {
            if (shopShippingVoucherMap.containsKey(shopId)) {
                if (strictMode) {
                    throw new BusinessException(ErrorCode.INVALID_INPUT_DATA);
                }
                warnings.add("Shop " + sv.getShop().getName() + " chỉ áp dụng tối đa 1 voucher vận chuyển. Đã bỏ qua mã " + sv.getCode());
            } else {
                shopShippingVoucherMap.put(shopId, sv);
            }
        }
    }

    private boolean isVoucherGatekeeperValid(
            Voucher v,
            LocalDateTime now,
            Map<UUID, Long> userVoucherUsageMap,
            List<String> warnings,
            boolean strictMode
    ) {
        if (v.getStartDate() != null && v.getStartDate().isAfter(now)) {
            if (strictMode) {
                throw new BusinessException(ErrorCode.INVALID_VOUCHER_DATES);
            }
            warnings.add("Mã giảm giá " + v.getCode() + " chưa đến thời gian áp dụng (Bắt đầu từ " + v.getStartDate().format(DATE_FORMATTER) + ")");
            return false;
        }
        if (v.getEndDate() != null && v.getEndDate().isBefore(now)) {
            if (strictMode) {
                throw new BusinessException(ErrorCode.VOUCHER_EXPIRED);
            }
            warnings.add("Mã giảm giá " + v.getCode() + " đã hết hạn sử dụng vào ngày " + v.getEndDate().format(DATE_FORMATTER));
            return false;
        }
        int used = v.getUsedCount() != null ? v.getUsedCount() : 0;
        int reserved = v.getReservedCount() != null ? v.getReservedCount() : 0;
        if (v.getUsageLimit() != null && (used + reserved) >= v.getUsageLimit()) {
            if (strictMode) {
                throw new BusinessException(ErrorCode.VOUCHER_OUT_OF_STOCK);
            }
            warnings.add("Mã giảm giá " + v.getCode() + " đã hết lượt sử dụng trên toàn hệ thống (Hết slot)");
            return false;
        }
        int perUserLimit = v.getUsageLimitPerUser() != null ? v.getUsageLimitPerUser() : 1;
        if (userVoucherUsageMap.getOrDefault(v.getId(), 0L) >= perUserLimit) {
            if (strictMode) {
                throw new BusinessException(ErrorCode.VOUCHER_USAGE_LIMIT_EXCEEDED);
            }
            warnings.add("Bạn đã sử dụng hết số lượt cho phép (" + perUserLimit + " lượt) của mã " + v.getCode());
            return false;
        }
        return true;
    }

    private String formatUpsellAmount(BigDecimal diffAmount) {
        long roundedUpsell = diffAmount.setScale(0, RoundingMode.HALF_UP).longValue();
        return String.format(Locale.GERMAN, "%,d", roundedUpsell);
    }

    public record ShopVoucherSelection(
            Map<UUID, Voucher> productVouchers,
            Map<UUID, Voucher> shippingVouchers
    ) {}
}
