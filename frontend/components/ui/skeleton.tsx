import { cn } from '@/lib/utils'

/** A grey placeholder bar while data loads (it pulses because something really is loading). */
function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      className={cn('animate-pulse rounded-[6px] bg-muted motion-reduce:animate-none', className)}
      {...props}
    />
  )
}

export { Skeleton }
