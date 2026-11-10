use std::time::Duration;

use mayo_providers::ProviderError;

/// Cuántas veces y cuánto se espera ante un fallo pasajero del proveedor.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct RetryPolicy {
    /// Intentos en total (el primero cuenta).
    pub max_attempts: u32,
    pub base: Duration,
    pub cap: Duration,
}

impl Default for RetryPolicy {
    fn default() -> Self {
        Self { max_attempts: 5, base: Duration::from_secs(1), cap: Duration::from_secs(30) }
    }
}

impl RetryPolicy {
    /// La espera antes del intento siguiente a `attempt` (1 = el primero), o
    /// `None` si ya no se reintenta. Respeta el `retry-after` del proveedor.
    pub fn wait(&self, attempt: u32, error: &ProviderError) -> Option<Duration> {
        if attempt >= self.max_attempts || !error.is_retryable() {
            return None;
        }
        let backoff = self.base.saturating_mul(2u32.saturating_pow(attempt.saturating_sub(1)));
        Some(error.retry_after().unwrap_or(backoff).min(self.cap))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn http(status: u16, retry_after: Option<u64>) -> ProviderError {
        ProviderError::Http {
            provider: "x".into(),
            status,
            message: String::new(),
            retry_after: retry_after.map(Duration::from_secs),
        }
    }

    #[test]
    fn espera_creciente_con_tope() {
        let policy = RetryPolicy::default();
        let error = http(503, None);
        assert_eq!(policy.wait(1, &error), Some(Duration::from_secs(1)));
        assert_eq!(policy.wait(2, &error), Some(Duration::from_secs(2)));
        assert_eq!(policy.wait(4, &error), Some(Duration::from_secs(8)));
        assert_eq!(policy.wait(5, &error), None);
    }

    #[test]
    fn respeta_retry_after_y_no_reintenta_lo_definitivo() {
        let policy = RetryPolicy::default();
        assert_eq!(policy.wait(1, &http(429, Some(7))), Some(Duration::from_secs(7)));
        assert_eq!(policy.wait(1, &http(429, Some(900))), Some(Duration::from_secs(30)));
        assert_eq!(policy.wait(1, &http(401, None)), None);
    }
}
