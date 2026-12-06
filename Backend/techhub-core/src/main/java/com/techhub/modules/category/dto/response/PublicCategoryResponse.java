package com.techhub.modules.category.dto.response;

import java.util.UUID;

public record PublicCategoryResponse(
        UUID id,
        String name,
        String slug,
        String description
) {}
