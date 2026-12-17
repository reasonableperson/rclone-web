import rclone from '@/rclone/client'

export async function listRemote(
    fs: string,
    remote: string,
    signal: AbortSignal,
    dirsOnly = false
) {
    const response = await rclone('/operations/list', {
        body: { fs, remote, opt: { noMimeType: true, ...(dirsOnly && { dirsOnly }) } },
        signal,
    })
    return response.list ?? []
}
