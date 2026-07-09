'use client';

import { Dialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { useRef, type ReactNode, type RefObject } from 'react';

interface AppDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
  viewportClassName?: string;
  initialFocus?: RefObject<HTMLElement | null>;
  finalFocus?: RefObject<HTMLElement | null>;
  showClose?: boolean;
}

export function AppDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  className = '',
  viewportClassName = '',
  initialFocus,
  finalFocus,
  showClose = true,
}: AppDialogProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange} modal>
      <Dialog.Portal>
        <Dialog.Backdrop className="prs-dialog-backdrop" />
        <Dialog.Viewport className={`prs-dialog-viewport ${viewportClassName}`.trim()}>
          <Dialog.Popup
            className={`prs-dialog-popup ${className}`.trim()}
            initialFocus={initialFocus ?? closeButtonRef}
            finalFocus={finalFocus}
          >
            <div className="prs-dialog-heading">
              <div>
                <Dialog.Title className="prs-dialog-title">{title}</Dialog.Title>
                {description && (
                  <Dialog.Description className="prs-dialog-description">
                    {description}
                  </Dialog.Description>
                )}
              </div>
              {showClose && (
                <Dialog.Close ref={closeButtonRef} className="prs-dialog-close" aria-label="ปิด">
                  <X aria-hidden="true" />
                </Dialog.Close>
              )}
            </div>
            {children}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
