type AnyFunction = (...args: never[]) => unknown;

type Last<T extends readonly AnyFunction[]> = T extends readonly [
    ...AnyFunction[],
    infer L extends AnyFunction,
]
    ? L
    : never;

export function computeCombined<const T extends readonly AnyFunction[]>(
    fns: T
): ReturnType<Last<T>> | undefined {
    let args: unknown = [];

    // eslint-disable-next-line no-restricted-syntax
    for (const func of fns) {
        if (args === undefined) {
            return undefined;
        }

        const callArgs = Array.isArray(args) ? args : [args];
        args = (func as (...params: unknown[]) => unknown)(...callArgs);
    }

    return args as ReturnType<Last<T>> | undefined;
}
