import { navigateTo, toolUrl } from './url';

const HANDOFF_KEY = 'devforge:handoff';

export interface ToolHandoff {
  targetSlug: string;
  content: string;
  timestamp: number;
}

export function handoffToTool(targetSlug: string, content: string): void {
  try {
    const payload: ToolHandoff = {
      targetSlug,
      content,
      timestamp: Date.now(),
    };
    sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota issues
  }
  navigateTo(toolUrl(targetSlug));
}

export function consumeHandoff(currentSlug: string): string | null {
  try {
    const raw = sessionStorage.getItem(HANDOFF_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ToolHandoff;
    if (parsed.targetSlug === currentSlug && Date.now() - parsed.timestamp < 60_000) {
      sessionStorage.removeItem(HANDOFF_KEY);
      return parsed.content;
    }
    return null;
  } catch {
    return null;
  }
}
