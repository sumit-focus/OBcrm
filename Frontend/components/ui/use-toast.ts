"use client"

import * as React from "react"

export interface Toast {
    id: string
    title?: React.ReactNode
    description?: React.ReactNode
    action?: React.ReactNode
    variant?: "default" | "destructive"
}

const actionTypes = {
    ADD_TOAST: "ADD_TOAST",
    UPDATE_TOAST: "UPDATE_TOAST",
    DISMISS_TOAST: "DISMISS_TOAST",
    REMOVE_TOAST: "REMOVE_TOAST",
} as const

let count = 0
function genId() {
    count = (count + 1) % Number.MAX_SAFE_INTEGER
    return count.toString()
}

type Action =
    | { type: typeof actionTypes.ADD_TOAST; toast: Toast }
    | { type: typeof actionTypes.UPDATE_TOAST; toast: Partial<Toast> }
    | { type: typeof actionTypes.DISMISS_TOAST; toastId?: Toast["id"] }
    | { type: typeof actionTypes.REMOVE_TOAST; toastId?: Toast["id"] }

interface State {
    toasts: Toast[]
}

const toastListeners: Array<(state: State) => void> = []
let memoryState: State = { toasts: [] }

function dispatch(action: Action) {
    memoryState = reducer(memoryState, action)
    toastListeners.forEach((listener) => listener(memoryState))
}

function reducer(state: State, action: Action): State {
    switch (action.type) {
        case "ADD_TOAST":
            return { ...state, toasts: [action.toast, ...state.toasts].slice(0, 5) }
        case "UPDATE_TOAST":
            return {
                ...state,
                toasts: state.toasts.map((t) =>
                    t.id === action.toast.id ? { ...t, ...action.toast } : t
                ),
            }
        case "DISMISS_TOAST":
            return { ...state, toasts: state.toasts.filter((t) => t.id !== action.toastId) }
        case "REMOVE_TOAST":
            return { ...state, toasts: state.toasts.filter((t) => t.id !== action.toastId) }
    }
    return state;
}

export function toast({ ...props }: Omit<Toast, "id">) {
    const id = genId()
    const update = (props: Toast) => dispatch({ type: "UPDATE_TOAST", toast: { ...props, id } })
    const dismiss = () => dispatch({ type: "DISMISS_TOAST", toastId: id })

    dispatch({
        type: "ADD_TOAST",
        toast: {
            ...props,
            id,
        },
    })
    return { id, dismiss, update }
}

export function useToast() {
    const [state, setState] = React.useState<State>(memoryState)
    React.useEffect(() => {
        toastListeners.push(setState)
        return () => {
            const index = toastListeners.indexOf(setState)
            if (index > -1) toastListeners.splice(index, 1)
        }
    }, [state])
    return {
        ...state,
        toast,
        dismiss: (toastId?: string) => dispatch({ type: "DISMISS_TOAST", toastId }),
    }
}
