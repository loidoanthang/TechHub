package com.techhub.modules.cart.dto.response;

import java.util.Collections;
import java.util.List;

public record RecentCartResponse(
        int totalItemTypes,
        int remainingCount,
        List<RecentCartItemResponse> items
) {
    public static RecentCartResponse empty() {
        return new RecentCartResponse(0, 0, Collections.emptyList());
    }
}
