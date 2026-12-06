package com.techhub.modules.category.service;

import com.techhub.common.PageResponse;
import com.techhub.modules.category.dto.response.CategoryAttributeResponse;
import com.techhub.modules.category.dto.response.PublicCategoryResponse;

import java.util.List;
import java.util.UUID;

public interface CategoryService {
    PageResponse<PublicCategoryResponse> getCategories(int page, int size);
    List<CategoryAttributeResponse> getCategoryAttributes(UUID categoryId, Boolean filterableOnly);
}
