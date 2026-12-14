import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// The named sizes of the type scale must be known, or merging would mistake them for text colours.
const merge = extendTailwindMerge({ extend: { theme: { text: ['2xs', 'body', 'lead'] } } })

export const cn = (...inputs: ClassValue[]) => merge(clsx(inputs))
