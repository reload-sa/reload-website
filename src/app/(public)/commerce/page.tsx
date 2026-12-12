import { permanentRedirect } from "next/navigation";
// llms.txt and older links use /commerce; the canonical Arabic URL is /ar/commerce.
export default function CommerceRedirect() {
  permanentRedirect("/ar/commerce");
}
