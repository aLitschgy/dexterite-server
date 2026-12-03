// SPDX-License-Identifier: AGPL-3.0-only
// A modal dialog: a bottom sheet on mobile, a centred dialog on desktop (see ui.css).
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import { IconButton } from './Button.tsx';

export function Sheet({
  isOpen,
  onOpenChange,
  title,
  children,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode | ((close: () => void) => ReactNode);
}) {
  const { t } = useTranslation();
  return (
    <ModalOverlay
      className="sheet-overlay"
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable
    >
      <Modal className="sheet">
        <Dialog className="sheet__dialog">
          {({ close }) => (
            <>
              <div className="sheet__header">
                <Heading slot="title" className="sheet__title">
                  {title}
                </Heading>
                <IconButton icon={X} label={t('common.close')} onPress={close} />
              </div>
              <div className="sheet__body">
                {typeof children === 'function' ? children(close) : children}
              </div>
            </>
          )}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
