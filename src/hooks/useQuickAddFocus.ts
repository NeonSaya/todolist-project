import {
  type FocusEvent,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";

interface UseQuickAddFocusOptions {
  formRef: RefObject<HTMLFormElement | null>;
  popoverRef: RefObject<HTMLDivElement | null>;
  extraPopoverRef?: RefObject<HTMLDivElement | null>;
  inputRef: RefObject<HTMLInputElement | null>;
  noteInputRef: RefObject<HTMLInputElement | null>;
  showNote: boolean;
  saving: boolean;
}

function belongsToForm(
  node: EventTarget | null,
  formRef: RefObject<HTMLFormElement | null>,
  popoverRef: RefObject<HTMLDivElement | null>,
  extraPopoverRef?: RefObject<HTMLDivElement | null>,
) {
  return (
    node instanceof Node &&
    Boolean(
      formRef.current?.contains(node) ||
        popoverRef.current?.contains(node) ||
        extraPopoverRef?.current?.contains(node),
    )
  );
}

/**
 * Tracks QuickAddForm focus across the form and its portaled popovers:
 * - defers blur-collapse across outside pointer taps so rows below don't shift mid-click
 * - guards async-save refocus so background saves never steal focus after outside actions
 * - moves focus between note and title inputs after toggling the note field
 */
export function useQuickAddFocus({
  formRef,
  popoverRef,
  extraPopoverRef,
  inputRef,
  noteInputRef,
  showNote,
  saving,
}: UseQuickAddFocusOptions) {
  const [focused, setFocused] = useState(false);
  const outsidePointerRef = useRef(false);
  const interruptedRef = useRef(false);
  const pendingNoteFocusRef = useRef(false);

  useEffect(() => {
    if (!pendingNoteFocusRef.current) return;
    pendingNoteFocusRef.current = false;
    const target = showNote ? noteInputRef.current : inputRef.current;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "nearest" });
  }, [showNote, inputRef, noteInputRef]);

  const trackOutside = focused || saving;
  useEffect(() => {
    if (!trackOutside) return;
    const controller = new AbortController();
    const { signal } = controller;
    let pendingFrame: number | null = null;

    const cancelFrame = () => {
      if (pendingFrame !== null) {
        cancelAnimationFrame(pendingFrame);
        pendingFrame = null;
      }
    };

    const finish = () => {
      cancelFrame();
      if (!outsidePointerRef.current) return;
      outsidePointerRef.current = false;
      if (
        !belongsToForm(
          document.activeElement,
          formRef,
          popoverRef,
          extraPopoverRef,
        )
      ) {
        setFocused(false);
      }
    };

    window.addEventListener(
      "pointerdown",
      (event) => {
        if (
          !belongsToForm(event.target, formRef, popoverRef, extraPopoverRef)
        ) {
          cancelFrame();
          outsidePointerRef.current = true;
          interruptedRef.current = true;
        }
      },
      { capture: true, signal },
    );
    window.addEventListener(
      "focusin",
      (event) => {
        if (
          !belongsToForm(event.target, formRef, popoverRef, extraPopoverRef)
        ) {
          interruptedRef.current = true;
          if (!outsidePointerRef.current) setFocused(false);
        }
      },
      { capture: true, signal },
    );
    window.addEventListener(
      "click",
      () => {
        if (outsidePointerRef.current) queueMicrotask(finish);
      },
      { capture: true, signal },
    );
    window.addEventListener(
      "pointerup",
      () => {
        if (outsidePointerRef.current) {
          pendingFrame = requestAnimationFrame(finish);
        }
      },
      { capture: true, signal },
    );
    window.addEventListener("pointercancel", finish, { capture: true, signal });

    return () => {
      controller.abort();
      cancelFrame();
      outsidePointerRef.current = false;
    };
  }, [trackOutside, formRef, popoverRef, extraPopoverRef]);

  const beginSave = () => {
    const hadFocus = belongsToForm(
      document.activeElement,
      formRef,
      popoverRef,
      extraPopoverRef,
    );
    interruptedRef.current = false;
    return () => {
      const active = document.activeElement;
      if (
        hadFocus &&
        formRef.current?.isConnected &&
        !document.hidden &&
        !interruptedRef.current &&
        (belongsToForm(active, formRef, popoverRef, extraPopoverRef) ||
          active === null ||
          active === document.body)
      ) {
        inputRef.current?.focus();
      }
    };
  };

  const requestNoteFocus = () => {
    pendingNoteFocusRef.current = true;
  };

  const formFocusProps = {
    onFocus: () => setFocused(true),
    onBlur: (event: FocusEvent<HTMLFormElement>) => {
      const next = event.relatedTarget;
      if (belongsToForm(next, formRef, popoverRef, extraPopoverRef)) return;
      if (next) interruptedRef.current = true;
      if (!outsidePointerRef.current) setFocused(false);
    },
  };

  return { focused, beginSave, requestNoteFocus, formFocusProps };
}
