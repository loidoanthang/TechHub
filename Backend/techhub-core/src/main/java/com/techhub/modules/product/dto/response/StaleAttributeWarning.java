package com.techhub.modules.product.dto.response;

import java.util.List;

public record StaleAttributeWarning(
        String attributeName,
        Object currentValue,
        List<String> mergedOptions,
        String warningCode
) {}
