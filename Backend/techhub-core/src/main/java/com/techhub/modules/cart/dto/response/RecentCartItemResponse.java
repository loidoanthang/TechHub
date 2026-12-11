package com.techhub.modules.cart.dto.response;

import java.math.BigDecimal;
import java.util.UUID;

public record RecentCartItemResponse(
        UUID id,
        UUID productId,
        String productName,
        String productSlug,
        UUID variantId,
        String variantName,
        BigDecimal price,
        int quantity,
        String imageUrl
) {}
