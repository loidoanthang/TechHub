package com.techhub.modules.cart.service.pricing;

import com.techhub.modules.cart.dto.response.CartItemPreviewResponse;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

/**
 * Stateless mathematical allocator responsible solely for Two-Tier Pro-Rata
 * discount distribution (Platform -> Shops, Shop -> Items) and rounding residual adjustment.
 */
@Component
public class ProRataAllocator {

    public Map<UUID, BigDecimal> allocateProRataToShops(
            BigDecimal totalDiscount,
            BigDecimal totalBase,
            Map<UUID, BigDecimal> shopBaseMap
    ) {
        Map<UUID, BigDecimal> allocatedMap = new HashMap<>();
        if (totalDiscount.compareTo(BigDecimal.ZERO) <= 0 || totalBase.compareTo(BigDecimal.ZERO) <= 0) {
            return allocatedMap;
        }
        BigDecimal allocatedSum = BigDecimal.ZERO;
        UUID maxShopId = null;
        BigDecimal maxBase = BigDecimal.valueOf(-1);

        for (Map.Entry<UUID, BigDecimal> entry : shopBaseMap.entrySet()) {
            UUID sId = entry.getKey();
            BigDecimal base = entry.getValue();
            if (base.compareTo(maxBase) > 0) {
                maxBase = base;
                maxShopId = sId;
            }
            BigDecimal allocated = totalDiscount.multiply(base)
                    .divide(totalBase, 2, RoundingMode.HALF_UP)
                    .min(base);
            allocatedMap.put(sId, allocated);
            allocatedSum = allocatedSum.add(allocated);
        }

        BigDecimal diff = totalDiscount.subtract(allocatedSum);
        if (diff.compareTo(BigDecimal.ZERO) != 0 && maxShopId != null) {
            BigDecimal current = allocatedMap.get(maxShopId);
            BigDecimal maxShopBase = shopBaseMap.get(maxShopId);
            allocatedMap.put(maxShopId, current.add(diff).max(BigDecimal.ZERO).min(maxShopBase));
        }
        return allocatedMap;
    }

    public Map<UUID, BigDecimal> calculateItemShopDiscounts(
            List<CartItemPreviewResponse> items,
            BigDecimal shopSubtotal,
            BigDecimal shopProductDiscount
    ) {
        Map<UUID, BigDecimal> result = new LinkedHashMap<>();
        if (items == null || items.isEmpty()) {
            return result;
        }
        List<BigDecimal> subtotals = items.stream()
                .map(CartItemPreviewResponse::originalSubtotal)
                .toList();
        List<BigDecimal> discounts = computeProRataItemDiscounts(subtotals, shopSubtotal, shopProductDiscount);
        for (int i = 0; i < items.size(); i++) {
            result.put(items.get(i).cartItemId(), discounts.get(i));
        }
        return result;
    }

    public List<CartItemPreviewResponse> allocateProRataToItems(
            List<CartItemPreviewResponse> rawItems,
            BigDecimal shopSubtotal,
            BigDecimal totalProductDiscountForShop
    ) {
        if (totalProductDiscountForShop.compareTo(BigDecimal.ZERO) <= 0 || shopSubtotal.compareTo(BigDecimal.ZERO) <= 0) {
            return new ArrayList<>(rawItems);
        }

        List<BigDecimal> subtotals = rawItems.stream()
                .map(CartItemPreviewResponse::originalSubtotal)
                .toList();
        List<BigDecimal> discounts = computeProRataItemDiscounts(subtotals, shopSubtotal, totalProductDiscountForShop);

        List<CartItemPreviewResponse> finalItems = new ArrayList<>(rawItems.size());
        for (int i = 0; i < rawItems.size(); i++) {
            CartItemPreviewResponse item = rawItems.get(i);
            BigDecimal itemDiscount = discounts.get(i);
            BigDecimal finalItemSubtotal = item.originalSubtotal().subtract(itemDiscount).max(BigDecimal.ZERO);
            int qty = Math.max(1, item.quantity());
            BigDecimal discountedUnitPrice = finalItemSubtotal.divide(BigDecimal.valueOf(qty), 2, RoundingMode.HALF_UP);

            finalItems.add(new CartItemPreviewResponse(
                    item.cartItemId(),
                    item.productVariantId(),
                    item.productName(),
                    item.variantName(),
                    item.imageUrl(),
                    item.originalPrice(),
                    item.quantity(),
                    item.originalSubtotal(),
                    itemDiscount,
                    discountedUnitPrice,
                    finalItemSubtotal
            ));
        }

        return finalItems;
    }

    private List<BigDecimal> computeProRataItemDiscounts(
            List<BigDecimal> itemSubtotals,
            BigDecimal shopSubtotal,
            BigDecimal totalDiscount
    ) {
        BigDecimal zero = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        List<BigDecimal> discounts = new ArrayList<>(itemSubtotals.size());
        if (itemSubtotals.isEmpty() || totalDiscount == null || totalDiscount.compareTo(BigDecimal.ZERO) <= 0
                || shopSubtotal == null || shopSubtotal.compareTo(BigDecimal.ZERO) <= 0) {
            for (int i = 0; i < itemSubtotals.size(); i++) {
                discounts.add(zero);
            }
            return discounts;
        }

        BigDecimal allocatedSum = BigDecimal.ZERO;
        int maxItemIndex = -1;
        BigDecimal maxItemSubtotal = BigDecimal.valueOf(-1);

        for (int i = 0; i < itemSubtotals.size(); i++) {
            BigDecimal subtotal = itemSubtotals.get(i);
            if (subtotal.compareTo(maxItemSubtotal) > 0) {
                maxItemSubtotal = subtotal;
                maxItemIndex = i;
            }
            BigDecimal itemDiscount = totalDiscount.multiply(subtotal)
                    .divide(shopSubtotal, 2, RoundingMode.HALF_UP)
                    .min(subtotal);
            discounts.add(itemDiscount);
            allocatedSum = allocatedSum.add(itemDiscount);
        }

        BigDecimal diff = totalDiscount.subtract(allocatedSum);
        if (diff.compareTo(BigDecimal.ZERO) != 0 && maxItemIndex >= 0) {
            BigDecimal maxSubtotal = itemSubtotals.get(maxItemIndex);
            BigDecimal adjusted = discounts.get(maxItemIndex).add(diff)
                    .max(BigDecimal.ZERO).min(maxSubtotal);
            discounts.set(maxItemIndex, adjusted);
        }

        return discounts;
    }
}
