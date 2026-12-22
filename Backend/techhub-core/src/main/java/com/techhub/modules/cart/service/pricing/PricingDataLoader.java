package com.techhub.modules.cart.service.pricing;

import com.techhub.modules.cart.entity.CartItem;
import com.techhub.modules.product.entity.ProductImage;
import com.techhub.modules.product.repository.ProductImageRepository;
import com.techhub.modules.shipping.entity.ShippingOption;
import com.techhub.modules.shipping.repository.ShippingOptionRepository;
import com.techhub.modules.voucher.entity.Voucher;
import com.techhub.modules.voucher.enums.VoucherRedemptionStatus;
import com.techhub.modules.voucher.repository.VoucherRedemptionRepository;
import com.techhub.modules.voucher.repository.VoucherRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Responsible solely for batch-loading read-only pricing inputs (images, shipping fees,
 * vouchers, and user redemption counts) with zero N+1 queries.
 */
@Component
@RequiredArgsConstructor
public class PricingDataLoader {

    public static final BigDecimal DEFAULT_PLATFORM_SHIPPING_FEE =
            BigDecimal.valueOf(30000).setScale(2, RoundingMode.HALF_UP);

    private final ProductImageRepository productImageRepository;
    private final ShippingOptionRepository shippingOptionRepository;
    private final VoucherRepository voucherRepository;
    private final VoucherRedemptionRepository voucherRedemptionRepository;

    public Map<UUID, String> resolveFallbackCoverImages(List<CartItem> items) {
        Set<UUID> missingImageProductIds = items.stream()
                .filter(item -> item.getProduct() != null && item.getProductVariant() != null
                        && (item.getProductVariant().getImageUrl() == null || item.getProductVariant().getImageUrl().isBlank()))
                .map(item -> item.getProduct().getId())
                .collect(Collectors.toSet());

        Map<UUID, String> fallbackCoverMap = new HashMap<>();
        if (!missingImageProductIds.isEmpty()) {
            List<ProductImage> coverImages = productImageRepository.findByProductIdInAndDisplayOrder(missingImageProductIds, 0);
            for (ProductImage pi : coverImages) {
                fallbackCoverMap.put(pi.getProduct().getId(), pi.getImageUrl());
            }
        }
        return fallbackCoverMap;
    }

    public Map<UUID, BigDecimal> resolveShopShippingFees(Set<UUID> shopIds) {
        Map<UUID, BigDecimal> shopShippingFeeMap = new HashMap<>();
        List<ShippingOption> shippingOptions = shippingOptionRepository.findByShopIdIn(shopIds);
        for (ShippingOption so : shippingOptions) {
            if (so.getShop() != null && so.isActive() && so.getShippingFee() != null) {
                shopShippingFeeMap.put(so.getShop().getId(), so.getShippingFee().setScale(2, RoundingMode.HALF_UP));
            }
        }
        for (UUID sId : shopIds) {
            shopShippingFeeMap.putIfAbsent(sId, DEFAULT_PLATFORM_SHIPPING_FEE);
        }
        return shopShippingFeeMap;
    }

    public VoucherContext loadVoucherContext(
            UUID userId,
            List<UUID> shopVoucherIds,
            UUID platformVoucherId,
            UUID platformShippingVoucherId,
            Map<UUID, Voucher> preloadedVoucherMap,
            Map<UUID, Long> preloadedUserUsageMap
    ) {
        Set<UUID> allCandidateVoucherIds = collectCandidateVoucherIds(
                shopVoucherIds, platformVoucherId, platformShippingVoucherId
        );
        Map<UUID, Long> userVoucherUsageMap = resolveUserUsageMap(
                userId, allCandidateVoucherIds, preloadedUserUsageMap
        );
        Map<UUID, Voucher> candidateVoucherMap = resolveCandidateVoucherMap(
                allCandidateVoucherIds, preloadedVoucherMap
        );
        return new VoucherContext(candidateVoucherMap, userVoucherUsageMap);
    }

    private Set<UUID> collectCandidateVoucherIds(
            List<UUID> shopVoucherIds,
            UUID platformVoucherId,
            UUID platformShippingVoucherId
    ) {
        Set<UUID> ids = new HashSet<>();
        if (shopVoucherIds != null) {
            shopVoucherIds.stream().filter(Objects::nonNull).forEach(ids::add);
        }
        if (platformVoucherId != null) {
            ids.add(platformVoucherId);
        }
        if (platformShippingVoucherId != null) {
            ids.add(platformShippingVoucherId);
        }
        return ids;
    }

    private Map<UUID, Long> resolveUserUsageMap(
            UUID userId,
            Set<UUID> allCandidateVoucherIds,
            Map<UUID, Long> preloadedUserUsageMap
    ) {
        if (preloadedUserUsageMap != null) {
            return preloadedUserUsageMap;
        }
        Map<UUID, Long> usageMap = new HashMap<>();
        if (allCandidateVoucherIds.isEmpty()) {
            return usageMap;
        }
        List<Object[]> redemptions = voucherRedemptionRepository.countByUserIdAndVoucherIdInAndStatusIn(
                userId,
                allCandidateVoucherIds,
                List.of(VoucherRedemptionStatus.RESERVED, VoucherRedemptionStatus.REDEEMED)
        );
        for (Object[] row : redemptions) {
            UUID vId = (UUID) row[0];
            Long count = (row[1] instanceof Number n) ? n.longValue() : 0L;
            usageMap.put(vId, count);
        }
        return usageMap;
    }

    private Map<UUID, Voucher> resolveCandidateVoucherMap(
            Set<UUID> allCandidateVoucherIds,
            Map<UUID, Voucher> preloadedVoucherMap
    ) {
        if (preloadedVoucherMap != null) {
            return preloadedVoucherMap;
        }
        Map<UUID, Voucher> voucherMap = new HashMap<>();
        if (allCandidateVoucherIds.isEmpty()) {
            return voucherMap;
        }
        List<Voucher> fetchedVouchers = voucherRepository.findAllWithShopByIdIn(new ArrayList<>(allCandidateVoucherIds));
        for (Voucher v : fetchedVouchers) {
            voucherMap.put(v.getId(), v);
        }
        return voucherMap;
    }

    public record VoucherContext(
            Map<UUID, Voucher> candidateVoucherMap,
            Map<UUID, Long> userVoucherUsageMap
    ) {}
}
