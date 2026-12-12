import { Logo } from "./Logo";
import { SearchPill } from "./SearchPill";
import { UserMenu } from "./UserMenu";

/** Top bar. `wide` = explore page gutters; otherwise the narrower listing-page container. */
export function Header({ wide = true, children }: { wide?: boolean; children?: React.ReactNode }) {
  const container = wide ? "px-6 md:px-10 xl:px-20" : "mx-auto max-w-[1120px] px-6 md:px-10 xl:px-0";
  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white">
      <div className={`${container} flex h-20 items-center justify-between gap-4`}>
        <div className="flex-1">
          <Logo />
        </div>
        <div className="hidden md:block">
          <SearchPill />
        </div>
        <div className="flex flex-1 justify-end">
          <UserMenu />
        </div>
      </div>
      {children}
    </header>
  );
}
