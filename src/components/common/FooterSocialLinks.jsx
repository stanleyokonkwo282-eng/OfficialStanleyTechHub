import useSocialLinks from "../../hooks/useSocialLinks";
import { visibleSocialLinks } from "../../utils/socialLinks";

export default function FooterSocialLinks() {
  const { data } = useSocialLinks();
  const links = visibleSocialLinks(data?.links);
  if (!links.length) return null;

  return (
    <nav aria-label="Creators Hub Academy social media" className="max-w-7xl mx-auto mt-10 border-t border-zinc-800 pt-7">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-center gap-4">
        <h2 className="text-sm font-bold uppercase tracking-wider text-white text-center">Follow us</h2>
        <ul className="flex items-center justify-center gap-2 flex-wrap">
          {links.map((link, index) => {
            const Icon = link.icon;
            return (
              <li key={`${link.platform}-${index}`}>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`${link.label} (opens in a new tab)`}
                  aria-label={`Visit ${link.label} (opens in a new tab)`}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-zinc-700 bg-zinc-900 px-3 text-zinc-200 transition hover:border-yellow-400 hover:text-yellow-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-400"
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {link.platform === "custom" && <span className="max-w-40 truncate text-xs font-medium">{link.label}</span>}
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
