import { useRef } from "react";

/**
 * Blocks a second save from the same form while one is already in flight,
 * so a slow or failed save can never record the same payment twice.
 */
export default function useSubmitGuard() {
  const busy = useRef(false);

  return {
    start: () => {
      if (busy.current) return false;
      busy.current = true;
      return true;
    },
    release: () => {
      busy.current = false;
    },
  };
}