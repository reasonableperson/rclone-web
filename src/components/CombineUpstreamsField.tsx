import { useQuery } from '@tanstack/react-query'
import { CloudIcon, FolderIcon, FolderPlusIcon, PencilIcon, TrashIcon } from 'lucide-react'
import { Fragment, useId, useState } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldDescription, FieldLabel, FieldTitle } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { useT } from '@/lib/i18n'
import rclone from '@/rclone/client'
import { listRemote } from '@/rclone/list'

type Upstream = { name: string; source: string }

// rclone stores upstreams as a CSV record with spaces as the delimiter.
function parseUpstreams(value: string): Upstream[] | null {
    const entries: Upstream[] = []
    const field = /(?:"((?:[^"]|"")*)"|([^" \r\n]+))(?= |$)/y
    while (field.lastIndex < value.length) {
        const match = field.exec(value)
        if (!match) return null
        const mapping = match[2] ?? match[1].replaceAll('""', '"')
        const separator = mapping.indexOf('=')
        if (separator < 1 || separator === mapping.length - 1) return null
        entries.push({ name: mapping.slice(0, separator), source: mapping.slice(separator + 1) })
        if (field.lastIndex === value.length) break
        field.lastIndex += 1
        if (field.lastIndex === value.length) return null
    }
    return entries
}

function serializeUpstreams(entries: Upstream[]) {
    return entries
        .map(({ name, source }) => {
            const mapping = `${name}=${source}`
            return /[ "\r\n]|^\s/.test(mapping) ? `"${mapping.replaceAll('"', '""')}"` : mapping
        })
        .join(' ')
}

function UpstreamDialog({
    entry,
    takenNames,
    remoteName,
    onClose,
    onSave,
}: {
    entry: Upstream | undefined
    takenNames: string[]
    remoteName: string
    onClose: () => void
    onSave: (entry: Upstream) => void
}) {
    const t = useT()
    const nameId = useId()
    const [name, setName] = useState(entry?.name)
    const [remote, setRemote] = useState('')
    const [folders, setFolders] = useState<string[]>([])
    const remotesQuery = useQuery({
        queryKey: ['remotes', 'names'],
        queryFn: async ({ signal }) => {
            const response = await rclone('/config/listremotes', { signal })
            return [...(response.remotes ?? [])].sort((a, b) => a.localeCompare(b))
        },
        retry: false,
    })
    const foldersQuery = useQuery({
        queryKey: ['remote-browse', `${remote}:`, folders.join('/'), 'folders'] as const,
        queryFn: async ({ queryKey: [, fs, path], signal }) => {
            const items = await listRemote(fs, path, signal, true)
            return items
                .filter((item) => item.IsDir || item.IsBucket)
                .map((item) => item.Name)
                .sort((a, b) => a.localeCompare(b))
        },
        enabled: Boolean(remote),
        retry: false,
    })
    const listing = remote ? foldersQuery : remotesQuery
    const choices = remote
        ? foldersQuery.data
        : remotesQuery.data?.filter((item) => item !== remoteName)
    const alias = name ?? folders.at(-1) ?? remote
    const source = remote ? `${remote}:${folders.join('/')}` : entry?.source
    const duplicate = takenNames.includes(alias)
    const invalidName = !alias.trim() || /[/=\r\n]/.test(alias) || alias === '.' || alias === '..'
    const Icon = remote ? FolderIcon : CloudIcon

    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open) onClose()
            }}
        >
            <DialogContent className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>{t(entry ? 'combine.edit' : 'combine.add')}</DialogTitle>
                </DialogHeader>
                <div className="min-h-0 space-y-4 overflow-y-auto p-1">
                    <Field>
                        <FieldLabel htmlFor={nameId}>{t('combine.name')}</FieldLabel>
                        <Input
                            id={nameId}
                            value={alias}
                            onChange={(event) => setName(event.target.value)}
                            aria-invalid={duplicate || (Boolean(alias) && invalidName)}
                            autoComplete="off"
                            spellCheck={false}
                        />
                        <FieldDescription>
                            {t(duplicate ? 'combine.duplicateName' : 'combine.nameHint')}
                        </FieldDescription>
                    </Field>
                    <Breadcrumb aria-label={t('combine.chooseFolder')}>
                        <BreadcrumbList>
                            <BreadcrumbItem>
                                {remote ? (
                                    <button
                                        type="button"
                                        className="hover:text-foreground"
                                        onClick={() => {
                                            setRemote('')
                                            setFolders([])
                                        }}
                                    >
                                        {t('remotesDetails.sidebarRemotes')}
                                    </button>
                                ) : (
                                    <BreadcrumbPage>
                                        {t('remotesDetails.sidebarRemotes')}
                                    </BreadcrumbPage>
                                )}
                            </BreadcrumbItem>
                            {remote &&
                                [remote, ...folders].map((part, index) => (
                                    <Fragment key={index}>
                                        <BreadcrumbSeparator />
                                        <BreadcrumbItem>
                                            {index === folders.length ? (
                                                <BreadcrumbPage>{part}</BreadcrumbPage>
                                            ) : (
                                                <button
                                                    type="button"
                                                    className="hover:text-foreground"
                                                    onClick={() =>
                                                        setFolders(folders.slice(0, index))
                                                    }
                                                >
                                                    {part}
                                                </button>
                                            )}
                                        </BreadcrumbItem>
                                    </Fragment>
                                ))}
                        </BreadcrumbList>
                    </Breadcrumb>
                    <div
                        className="h-48 overflow-y-auto rounded-lg border p-1"
                        aria-busy={listing.isPending}
                    >
                        {listing.isPending ? (
                            <div className="flex h-full items-center justify-center">
                                <Spinner />
                            </div>
                        ) : listing.isError ? (
                            <Alert variant="destructive">
                                <AlertTitle>
                                    {t(
                                        remote
                                            ? 'combine.listError'
                                            : 'remotesDetails.failedToLoadRemotes'
                                    )}
                                </AlertTitle>
                                <AlertDescription>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => void listing.refetch()}
                                    >
                                        {t('combine.retry')}
                                    </Button>
                                </AlertDescription>
                            </Alert>
                        ) : choices?.length ? (
                            choices.map((choice, index) => (
                                <Button
                                    key={index}
                                    type="button"
                                    variant="ghost"
                                    className="w-full justify-start"
                                    onClick={() => {
                                        if (remote) {
                                            setFolders([...folders, choice])
                                        } else {
                                            setRemote(choice)
                                        }
                                    }}
                                >
                                    <Icon />
                                    <span className="truncate">{choice}</span>
                                </Button>
                            ))
                        ) : (
                            <p className="p-2 text-muted-foreground">
                                {t(remote ? 'combine.noFolders' : 'remotesDetails.noRemotes')}
                            </p>
                        )}
                    </div>
                    {source && <p className="break-all font-mono text-sm">{source}</p>}
                </div>
                <DialogFooter>
                    <DialogClose render={<Button type="button" variant="outline" />}>
                        {t('common.cancel')}
                    </DialogClose>
                    <Button
                        type="button"
                        disabled={
                            !source ||
                            invalidName ||
                            duplicate ||
                            (Boolean(remote) && !foldersQuery.isSuccess)
                        }
                        onClick={() => {
                            if (source) onSave({ name: alias, source })
                        }}
                    >
                        {t(entry ? 'common.saveChanges' : 'combine.useFolder')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

export function CombineUpstreamsField({
    value,
    onChange,
    remoteName,
}: {
    value: string
    onChange: (value: string) => void
    remoteName: string
}) {
    const t = useT()
    const labelId = useId()
    const [editing, setEditing] = useState<number | null>(null)
    const entries = parseUpstreams(value)

    if (!entries) {
        return (
            <Field>
                <FieldLabel htmlFor={labelId}>{t('combine.upstreams')}</FieldLabel>
                <Textarea
                    id={labelId}
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                />
                <FieldDescription>{t('combine.syntaxHint')}</FieldDescription>
            </Field>
        )
    }

    return (
        <Field aria-labelledby={labelId}>
            <FieldTitle id={labelId}>{t('combine.upstreams')}</FieldTitle>
            {entries.length > 0 && (
                <ul className="divide-y rounded-lg border">
                    {entries.map(({ name, source }, index) => (
                        <li key={index} className="flex items-center gap-2 px-3 py-2">
                            <FolderIcon className="size-4 shrink-0 text-muted-foreground" />
                            <div className="min-w-0 flex-1">
                                <p className="break-all text-sm font-medium">{name}</p>
                                <p className="break-all font-mono text-xs text-muted-foreground">
                                    {source}
                                </p>
                            </div>
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                aria-label={t('combine.editNamed', { name })}
                                onClick={() => setEditing(index)}
                            >
                                <PencilIcon />
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                aria-label={t('combine.removeNamed', { name })}
                                onClick={() =>
                                    onChange(
                                        serializeUpstreams(entries.filter((_, i) => i !== index))
                                    )
                                }
                            >
                                <TrashIcon />
                            </Button>
                        </li>
                    ))}
                </ul>
            )}
            <div>
                <Button type="button" variant="outline" onClick={() => setEditing(entries.length)}>
                    <FolderPlusIcon />
                    {t('combine.add')}
                </Button>
            </div>
            {editing !== null && (
                <UpstreamDialog
                    entry={entries[editing]}
                    takenNames={entries
                        .filter((_, index) => index !== editing)
                        .map((entry) => entry.name)}
                    remoteName={remoteName}
                    onClose={() => setEditing(null)}
                    onSave={(entry) => {
                        const next = [...entries]
                        next[editing] = entry
                        onChange(serializeUpstreams(next))
                        setEditing(null)
                    }}
                />
            )}
        </Field>
    )
}
