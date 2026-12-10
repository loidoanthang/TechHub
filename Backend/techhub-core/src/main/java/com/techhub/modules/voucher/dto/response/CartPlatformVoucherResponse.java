package com.techhub.modules.voucher.dto.response;

import com.techhub.modules.voucher.entity.Voucher;
import com.techhub.modules.voucher.enums.DiscountType;
import com.techhub.modules.voucher.enums.VoucherAppliesTo;
import com.techhub.modules.voucher.enums.VoucherType;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.UUID;

public record CartPlatformVoucherResponse(
    UUID id,
    String code,
    String name,
    VoucherType type,
    VoucherAppliesTo appliesTo,
    DiscountType discountType,
    BigDecimal discountValue,
    BigDecimal minOrderAmount,
    BigDecimal maxDiscountAmount,
    LocalDateTime startDate,
    LocalDateTime endDate,
    Boolean isEligible,
    BigDecimal estimatedDiscount
) {

    public static CartPlatformVoucherResponse from(Voucher voucher, BigDecimal orderAmount, BigDecimal shippingFee) {
        if (voucher == null) {
            return null;
        }

        Boolean isEligible = null;
        BigDecimal estimatedDiscount = null;

        if (orderAmount != null) {
            BigDecimal effectiveOrderAmount = orderAmount.compareTo(BigDecimal.ZERO) < 0
                    ? BigDecimal.ZERO
                    : orderAmount;
            BigDecimal minOrder = voucher.getMinOrderAmount() != null
                    ? voucher.getMinOrderAmount()
                    : BigDecimal.ZERO;

            if (effectiveOrderAmount.compareTo(minOrder) >= 0) {
                isEligible = true;

                if (voucher.getAppliesTo() == VoucherAppliesTo.SHIPPING_FEE) {
                    BigDecimal effectiveShipping = (shippingFee != null && shippingFee.compareTo(BigDecimal.ZERO) > 0)
                            ? shippingFee
                            : null;
                    if (voucher.getDiscountType() == DiscountType.FIXED_AMOUNT) {
                        estimatedDiscount = effectiveShipping != null
                                ? voucher.getDiscountValue().min(effectiveShipping)
                                : voucher.getDiscountValue();
                    } else { // PERCENTAGE
                        BigDecimal baseAmount = effectiveShipping != null ? effectiveShipping : BigDecimal.ZERO;
                        BigDecimal rawDiscount = baseAmount
                                .multiply(voucher.getDiscountValue())
                                .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
                        if (voucher.getMaxDiscountAmount() != null) {
                            rawDiscount = rawDiscount.min(voucher.getMaxDiscountAmount());
                        }
                        estimatedDiscount = rawDiscount;
                    }
                } else { // PRODUCT
                    if (voucher.getDiscountType() == DiscountType.FIXED_AMOUNT) {
                        estimatedDiscount = voucher.getDiscountValue().min(effectiveOrderAmount);
                    } else { // PERCENTAGE
                        BigDecimal rawDiscount = effectiveOrderAmount
                                .multiply(voucher.getDiscountValue())
                                .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
                        if (voucher.getMaxDiscountAmount() != null) {
                            rawDiscount = rawDiscount.min(voucher.getMaxDiscountAmount());
                        }
                        estimatedDiscount = rawDiscount.min(effectiveOrderAmount);
                    }
                }
            } else {
                isEligible = false;
                estimatedDiscount = BigDecimal.ZERO;
            }
        }

        return new CartPlatformVoucherResponse(
                voucher.getId(),
                voucher.getCode(),
                voucher.getName(),
                voucher.getType(),
                voucher.getAppliesTo(),
                voucher.getDiscountType(),
                voucher.getDiscountValue(),
                voucher.getMinOrderAmount(),
                voucher.getMaxDiscountAmount(),
                voucher.getStartDate(),
                voucher.getEndDate(),
                isEligible,
                estimatedDiscount
        );
    }

    public static CartPlatformVoucherResponse from(Voucher voucher) {
        return from(voucher, null, null);
    }
}
