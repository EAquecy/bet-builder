import type { ReactNode } from 'react'

/** The picture at the top of a match page. The title sits straight on it, over a shade that fades upward so the picture stays in view. */
export function Banner({ title, date, children }: { title: string; date: string; children: ReactNode }) {
  return (
    <div className="relative -mx-4 -mt-6 mb-5 flex h-44 items-end overflow-hidden sm:-mx-6 sm:h-52">
      {children}
      <div className="absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-t from-night/90 via-night/55 to-transparent" aria-hidden />
      <h1 className="relative px-4 pb-3 leading-tight font-extrabold text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.7)] sm:px-6 sm:pb-4">
        <span className="block text-2xl sm:text-4xl">{title}</span> <span className="sr-only">— </span><span className="text-base font-semibold sm:text-xl">{date}</span>
      </h1>
    </div>
  )
}
