import { useQuery } from "@tanstack/react-query";
import { fetchSocialLinks, SOCIAL_LINKS_QUERY_KEY } from "../utils/socialLinks";

export default function useSocialLinks(options = {}) {
  return useQuery({
    queryKey: SOCIAL_LINKS_QUERY_KEY,
    queryFn: fetchSocialLinks,
    staleTime: 60_000,
    retry: 1,
    ...options,
  });
}
