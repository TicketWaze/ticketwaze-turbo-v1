"use client";

import { useEffect, useState } from "react";

export type OpenMethods = { moncash: boolean; natcash: boolean };

/**
 * Which of Moncash and Natcash can be used now. The API sets one aside while
 * it is down (`services/payment_pause.ts`), and refuses it too: until it has
 * answered, both are shown.
 */
export function useOpenMethods(): OpenMethods {
  const [methods, setMethods] = useState<OpenMethods>({
    moncash: true,
    natcash: true,
  });
  useEffect(() => {
    const controller = new AbortController();
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/payments/methods`, {
      signal: controller.signal,
    })
      .then((response) => response.json())
      .then((body: { methods?: OpenMethods }) => {
        if (body.methods) setMethods(body.methods);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return methods;
}
