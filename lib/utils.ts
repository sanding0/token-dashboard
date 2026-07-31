import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function isMobile(){
  return /iPhone|iPad|Android/i.test(navigator.userAgent)
}

export function formatUnixSecondsToDateTime(unixSeconds: bigint) {
  if (unixSeconds === BigInt(0)) return null
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(Number(unixSeconds) * 1000))
}
