export class CompileError extends SyntaxError {
    /** One-based line and UTF-16 column in the Blood source. */
    readonly line: number
    readonly column: number
    /** UTF-16 offset for selectionStart / selectionEnd. */
    readonly offset: number
    readonly byteOffset: number
    constructor(message: string, source: Uint8Array, byteOffset: number)
}

export interface Column {
    readonly type: string
    readonly write: boolean
    /** Absent for f32. All fields in a column have the same kind. */
    readonly kind?: "i32"
    readonly fields: readonly string[]
    /** Bytes per row, one 32-bit scalar per field. */
    readonly stride: number
}

export type Run = (count: number, ...columnByteOffsetsAndScalars: number[]) => void

export interface Program {
    readonly name: string
    readonly params: readonly string[]
    readonly columns: readonly Column[]
    readonly bytes: Uint8Array
    readonly module: WebAssembly.Module
    instantiate(memory: WebAssembly.Memory): Run
}

export interface CompileOptions {
    /** Fields in memory order. A list of names alone specifies f32. */
    components?: Readonly<Record<string, readonly string[] | {
        readonly fields: readonly string[]
        readonly kind: "f32" | "i32"
    }>>
}

export interface Compiler {
    compile(source: string, options?: CompileOptions): Program
    /** Independent query results in source order, each with its own row count. */
    compileQueries(source: string, options?: CompileOptions): readonly Program[]
}

export function createCompiler(input: BufferSource | WebAssembly.Module): Compiler
export function loadCompiler(input?: BufferSource | WebAssembly.Module | URL | string): Promise<Compiler>
