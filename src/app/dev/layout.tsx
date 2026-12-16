import { CommunityActions } from "@/components/community/save-button";

/** Development previews render fictional records: Save buttons and other community actions are off. */
export default function DevLayout({ children }: { children: React.ReactNode }) {
  return <CommunityActions enabled={false}>{children}</CommunityActions>;
}
