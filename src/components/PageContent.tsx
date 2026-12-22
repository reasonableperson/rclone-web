import { cn } from '@/lib/ui'

export function PageContent({
    children,
    className,
}: {
    children: React.ReactNode
    className?: string
}) {
    return <div className={cn('px-6 pb-6', className)}>{children}</div>
}
