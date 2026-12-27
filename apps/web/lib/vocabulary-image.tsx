"use client";
/* eslint-disable @next/next/no-img-element -- Authenticated blob URLs cannot be fetched by Next image optimization. */

import { useEffect, useState } from "react";

const api = process.env.NEXT_PUBLIC_API_URL ?? "/api";

export function VocabularyImage({
  assetId,
  token,
  alt,
}: {
  assetId: string;
  token: string;
  alt: string;
}) {
  const [source, setSource] = useState("");
  useEffect(() => {
    let url = "";
    const controller = new AbortController();
    void fetch(`${api}/exercise-assets/${assetId}/content`, {
      headers: { authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error("Image unavailable");
        return response.blob();
      })
      .then((blob) => {
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setSource(url);
      })
      .catch(() => {
        if (!controller.signal.aborted) setSource("");
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [assetId, token]);
  return source ? (
    <img className="vocab-image" src={source} alt={alt} />
  ) : (
    <div className="vocab-image-placeholder">Loading image…</div>
  );
}
