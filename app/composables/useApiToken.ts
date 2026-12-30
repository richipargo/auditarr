import { clearStoredApiToken, getStoredApiToken, setStoredApiToken } from '~/utils/api';

export function useApiToken() {
  const token = useState<string>('auditarr-api-token', () => '');
  const hydrated = useState<boolean>('auditarr-api-token-hydrated', () => false);
  const isAuthModalOpen = useState<boolean>('auditarr-auth-modal-open', () => false);

  if (import.meta.client && !hydrated.value) {
    token.value = getStoredApiToken();
    hydrated.value = true;
  }

  const hasToken = computed(() => token.value.trim().length > 0);

  function saveToken(value: string) {
    const trimmed = value.trim();
    setStoredApiToken(trimmed);
    token.value = trimmed;
    hydrated.value = true;
  }

  function clearToken() {
    clearStoredApiToken();
    token.value = '';
    hydrated.value = true;
  }

  function openAuthModal() {
    if (import.meta.client && !hydrated.value) {
      token.value = getStoredApiToken();
      hydrated.value = true;
    }
    isAuthModalOpen.value = true;
  }

  function closeAuthModal() {
    isAuthModalOpen.value = false;
  }

  return {
    token,
    hasToken,
    isAuthModalOpen,
    saveToken,
    clearToken,
    openAuthModal,
    closeAuthModal,
  };
}
