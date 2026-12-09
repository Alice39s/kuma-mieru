'use client';

import { useThemeSystem } from '@/components/context/ThemeSystemContext';
import {
  Button,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from '@heroui/react';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';

export function AdminUnlockModal() {
  const t = useTranslations();
  const { isUnlockModalOpen, closeUnlockModal, unlockAdmin } = useThemeSystem();

  const [token, setToken] = useState('');
  const [isVisible, setIsVisible] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleClose = () => {
    setToken('');
    setIsVisible(false);
    setErrorMessage(null);
    closeUnlockModal();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = token.trim();
    if (!trimmed || isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const result = await unlockAdmin(trimmed);
      if (result.ok) {
        setToken('');
        setIsVisible(false);
        toast.success(t('playground.admin.unlockSuccess'));
        return;
      }

      if (result.error === 'rate_limited') {
        const seconds = result.retryAfterSeconds ?? 60;
        setErrorMessage(t('playground.admin.rateLimited', { seconds }));
      } else if (result.error === 'disabled') {
        setErrorMessage(t('playground.admin.disabled'));
      } else if (result.error === 'network_error') {
        setErrorMessage(t('playground.admin.networkError'));
      } else {
        setErrorMessage(t('playground.admin.invalidToken'));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isUnlockModalOpen}
      onOpenChange={open => {
        if (!open) handleClose();
      }}
      placement="center"
      backdrop="blur"
      size="sm"
      classNames={{
        wrapper: 'z-[95]',
        base: 'border border-divider bg-content1 text-foreground',
      }}
    >
      <ModalContent data-theme-playground="unlock-modal">
        <form
          onSubmit={event => {
            void handleSubmit(event);
          }}
        >
          <ModalHeader className="flex items-center gap-2 pb-1">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <span className="text-base font-semibold">{t('playground.admin.unlockTitle')}</span>
          </ModalHeader>
          <ModalBody className="gap-3 pt-2">
            <p className="text-xs leading-relaxed text-default-500">
              {t('playground.admin.unlockDescription')}
            </p>
            <Input
              aria-label={t('playground.admin.tokenLabel')}
              label={t('playground.admin.tokenLabel')}
              placeholder={t('playground.admin.tokenPlaceholder')}
              type={isVisible ? 'text' : 'password'}
              value={token}
              onValueChange={value => {
                setToken(value);
                if (errorMessage) setErrorMessage(null);
              }}
              autoComplete="current-password"
              spellCheck="false"
              autoFocus
              isInvalid={Boolean(errorMessage)}
              errorMessage={errorMessage ?? undefined}
              startContent={<Lock className="h-4 w-4 shrink-0 text-default-400" />}
              endContent={
                <button
                  type="button"
                  aria-label={isVisible ? 'Hide token' : 'Show token'}
                  onClick={() => setIsVisible(prev => !prev)}
                  className="rounded text-default-400 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-2"
                >
                  {isVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              }
            />
          </ModalBody>
          <ModalFooter className="pt-2">
            <Button variant="light" size="sm" onPress={handleClose} isDisabled={isSubmitting}>
              {t('playground.admin.cancel')}
            </Button>
            <Button
              type="submit"
              color="primary"
              size="sm"
              isLoading={isSubmitting}
              isDisabled={!token.trim()}
            >
              {t('playground.admin.unlockAction')}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
