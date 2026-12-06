package com.techhub.modules.category.dto.response;

import com.techhub.modules.category.enums.CategoryStatus;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public record CategoryDetailResponse(
        UUID id,
        String name,
        String slug,
        String description,
        CategoryStatus status,
        List<CategoryAttributeResponse> attributes,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {}
