package com.techhub.modules.category.service.impl;

import com.techhub.common.PageResponse;
import com.techhub.exception.BusinessException;
import com.techhub.exception.ErrorCode;
import com.techhub.modules.category.dto.response.CategoryAttributeResponse;
import com.techhub.modules.category.dto.response.PublicCategoryResponse;
import com.techhub.modules.category.entity.Category;
import com.techhub.modules.category.entity.CategoryAttribute;
import com.techhub.modules.category.enums.CategoryStatus;
import com.techhub.modules.category.repository.CategoryAttributeRepository;
import com.techhub.modules.category.repository.CategoryRepository;
import com.techhub.modules.category.service.CategoryService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class CategoryServiceImpl implements CategoryService {

    private static final int MAX_PAGE_SIZE = 10;

    private final CategoryRepository categoryRepository;
    private final CategoryAttributeRepository categoryAttributeRepository;

    @Override
    @Transactional(readOnly = true)
    public PageResponse<PublicCategoryResponse> getCategories(int page, int size) {
        int validPage = Math.max(page, 0);
        int validSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        log.info("Public fetching categories: page={}, size={}", validPage, validSize);

        // 1. Always sort alphabetically A-Z (name ASC) with deterministic tie-breaker (id ASC)
        Sort sort = Sort.by(Sort.Direction.ASC, "name").and(Sort.by(Sort.Direction.ASC, "id"));
        Pageable pageable = PageRequest.of(validPage, validSize, sort);

        // 2. Query active, non-deleted categories with pagination (BR-11A) in a single SQL query
        Page<Category> categoryPage = categoryRepository.findByStatusAndIsDeletedFalse(CategoryStatus.ACTIVE, pageable);

        // 3. Map to lean PublicCategoryResponse inside PageResponse (auto-computes totalPages)
        List<PublicCategoryResponse> content = categoryPage.getContent().stream()
                .map(cat -> new PublicCategoryResponse(
                        cat.getId(),
                        cat.getName(),
                        cat.getSlug(),
                        cat.getDescription()
                ))
                .toList();

        return PageResponse.from(categoryPage, content);
    }

    @Override
    @Transactional(readOnly = true)
    public List<CategoryAttributeResponse> getCategoryAttributes(UUID categoryId, Boolean filterableOnly) {
        log.info("Public fetching attributes for categoryId='{}', filterableOnly={}", categoryId, filterableOnly);

        Category category = categoryRepository.findByIdAndIsDeletedFalse(categoryId)
                .orElseThrow(() -> new BusinessException(ErrorCode.CATEGORY_NOT_FOUND));

        if (category.getStatus() == CategoryStatus.INACTIVE) {
            log.warn("Category {} is INACTIVE. Public access blocked (BR-11A).", categoryId);
            throw new BusinessException(ErrorCode.CATEGORY_INACTIVE);
        }

        List<CategoryAttribute> attributes = Boolean.TRUE.equals(filterableOnly)
                ? categoryAttributeRepository.findByCategoryIdAndIsFilterableTrueOrderByCreatedAtAsc(categoryId)
                : categoryAttributeRepository.findByCategoryIdOrderByCreatedAtAsc(categoryId);

        return attributes.stream()
                .map(attr -> new CategoryAttributeResponse(
                        attr.getId(),
                        attr.getName(),
                        attr.getDataType(),
                        attr.getOptions() != null ? attr.getOptions() : Collections.emptyList(),
                        attr.getSampleValue(),
                        attr.isFilterable(),
                        attr.getCreatedAt(),
                        attr.getUpdatedAt()
                ))
                .toList();
    }
}
