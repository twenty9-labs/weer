import { cn } from 'cn'

// One line of text that is still to come. Put it in the element that will hold the text, with the
// same classes: then the line is as high as the real one. The width goes in className.
//
// A span, not the div of Skeleton: in a built page the browser ends a paragraph at a div, and then
// React finds something else than it made and draws everything again.
export const TextSkeleton = ({ className }: { className: string }) => (
  <span
    data-slot="skeleton"
    aria-hidden="true"
    className={cn(
      'bg-muted inline-block h-[0.7em] max-w-full animate-pulse rounded-full align-baseline',
      className,
    )}
  />
)
