package com.techhub.modules.cart.service;

import com.techhub.modules.cart.dto.response.ShopCartPreviewGroupResponse;

import java.math.BigDecimal;
import java.util.List;

public record PricingCalculationResult(
        BigDecimal totalProductAmount,
        BigDecimal totalShippingFee,
        BigDecimal totalShopDiscountAmount,
        BigDecimal totalPlatformDiscountAmount,
        BigDecimal totalSavedAmount,
        BigDecimal finalProductAmount,
        BigDecimal finalShippingFee,
        BigDecimal finalTotalAmount,
        int totalSelectedItems,
        List<ShopCartPreviewGroupResponse> shops,
        List<String> warnings
) {}
