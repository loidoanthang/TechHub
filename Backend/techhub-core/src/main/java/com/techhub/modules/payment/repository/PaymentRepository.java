package com.techhub.modules.payment.repository;

import com.techhub.modules.payment.entity.Payment;
import com.techhub.modules.payment.enums.PaymentMethod;
import com.techhub.modules.payment.enums.PaymentStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface PaymentRepository extends JpaRepository<Payment, UUID> {

    Optional<Payment> findByTransactionId(String transactionId);

    Optional<Payment> findByIdempotencyKey(String idempotencyKey);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Payment p WHERE p.id = :id")
    Optional<Payment> findByIdForUpdate(@Param("id") UUID id);

    @Query("SELECT p FROM Payment p WHERE p.paymentMethod = :method AND p.status IN :statuses AND p.createdAt < :threshold")
    List<Payment> findExpiredPayments(
            @Param("method") PaymentMethod method,
            @Param("statuses") List<PaymentStatus> statuses,
            @Param("threshold") LocalDateTime threshold,
            Pageable pageable);
}
