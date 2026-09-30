"use client"

import { useActionState, useState, useTransition } from "react"
import { XIcon } from "lucide-react"
import { FormMessage } from "@/components/form/form-message"
import { SubmitButton } from "@/components/form/submit-button"
import { SITE } from "@/config/site"
import { useActionData } from "@/hooks/use-action-data"
import { findProvider } from "@/libs/ai/providers"
import {
  ALL_SCOPE,
  PAID_PROVIDERS,
  type SpendScope,
  type SpendStatus
} from "@/libs/ai/spend"
import { formatCost } from "@/libs/format"
import type { ActionResult } from "@/types/action-result"
import { getSpendLimits } from "../../actions/get-spend-limits"
import { removeSpendLimit } from "../../actions/remove-spend-limit"
import { saveSpendLimit } from "../../actions/save-spend-limit"
import { TabSection } from "./tab-section"
import { TabLoading } from "./tab-status"

const WARN_PERCENT = Math.round(SITE.limits.spend.warnAt * 100)

/**
 * El gasto de este mes y sus límites, en total o por proveedor. Al 80% el
 * chat avisa; al 100% solo responden los modelos gratis.
 */
export function SpendLimits() {
  // Cambia al guardar o quitar un límite: vuelve a cargar lo gastado.
  const [version, setVersion] = useState(0)
  const { data, failed } = useActionData(getSpendLimits, String(version))
  const [removeResult, setRemoveResult] = useState<ActionResult>({})
  const [removing, startRemove] = useTransition()

  /* Fuera de la plantilla: al guardar bien hay que recargar la lista, que
     vive en `useActionData` y no en la página. */
  const [result, formAction] = useActionState(
    async (previous: ActionResult, formData: FormData) => {
      const next = await saveSpendLimit(previous, formData)
      if (!next.error) setVersion((value) => value + 1)
      return next
    },
    {}
  )

  function remove(scope: SpendScope) {
    startRemove(async () => {
      const next = await removeSpendLimit(scope)
      setRemoveResult(next)
      if (!next.error) setVersion((value) => value + 1)
    })
  }

  const reset = resetDate()
  const monthly = data?.statuses.find((item) => item.scope === ALL_SCOPE)
  const byProvider =
    data?.statuses.filter((item) => item.scope !== ALL_SCOPE) ?? []

  return (
    <TabSection
      title="Gasto de este mes"
      description={`Lo que gastas con tus claves; los modelos gratis no cuentan. Se reinicia el ${reset}.`}
    >
      {failed && (
        <FormMessage
          result={{ error: "No pudimos cargar tu gasto. Intenta de nuevo." }}
        />
      )}
      {!data && !failed && <TabLoading>Cargando tu gasto…</TabLoading>}

      {data && (
        <div className="flex flex-col gap-4 rounded-xl bg-sidebar p-4">
          <div className="flex items-end justify-between gap-3">
            <p className="flex flex-col gap-0.5">
              <span className="text-xs text-muted-foreground">Llevas</span>
              <span className="text-2xl font-semibold tracking-tight tabular-nums">
                {formatCost(data.spent[ALL_SCOPE] ?? 0)}
              </span>
            </p>
            {monthly && (
              <p className="flex items-center gap-1 text-sm text-muted-foreground tabular-nums">
                de {formatCost(monthly.amount)} al mes
                <RemoveButton
                  label="Quitar el límite mensual"
                  disabled={removing}
                  onClick={() => remove(ALL_SCOPE)}
                />
              </p>
            )}
          </div>

          {monthly ? (
            <>
              <SpendBar status={monthly} />
              <p className="text-xs leading-relaxed text-muted-foreground">
                {limitHint(monthly, reset)}
              </p>
            </>
          ) : (
            <p className="text-xs leading-relaxed text-muted-foreground">
              Sin límite mensual. Ponle uno abajo y te avisamos al{" "}
              {WARN_PERCENT}% antes de gastar de más.
            </p>
          )}

          {byProvider.length > 0 && (
            <ul className="flex flex-col gap-3 pt-1">
              {byProvider.map((status) => (
                <ProviderLimit
                  key={status.scope}
                  status={status}
                  disabled={removing}
                  onRemove={() => remove(status.scope)}
                />
              ))}
            </ul>
          )}
        </div>
      )}
      <FormMessage result={removeResult} />

      <form
        action={formAction}
        className="flex flex-col gap-3"
      >
        <div>
          <h4 className="text-sm font-medium">Poner un límite</h4>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            Al {WARN_PERCENT}% te avisamos en el chat; al 100% se pausan los
            modelos de pago de ese límite. Si ya tiene uno, se reemplaza.
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-[1fr_9rem_auto]">
          <label className="flex flex-col gap-1.5">
            <span className="sr-only">Aplica a</span>
            <select
              name="scope"
              defaultValue={result.fields?.scope ?? ALL_SCOPE}
              className="h-10 w-full cursor-pointer rounded-lg bg-sidebar px-3 text-sm outline-none focus:bg-muted"
            >
              <option value={ALL_SCOPE}>Todo lo del mes</option>
              <optgroup label="Solo un proveedor">
                {PAID_PROVIDERS.map((provider) => (
                  <option
                    key={provider.id}
                    value={provider.id}
                  >
                    {provider.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          <label className="flex h-10 items-center rounded-lg bg-sidebar px-3 text-sm transition-colors focus-within:bg-muted">
            <span className="sr-only">Monto en dólares</span>
            <span
              aria-hidden
              className="text-muted-foreground"
            >
              $
            </span>
            <input
              name="amount"
              type="number"
              inputMode="decimal"
              min="0.01"
              max={SITE.limits.spend.maxAmount}
              step="0.01"
              required
              placeholder="10.00"
              defaultValue={result.fields?.amount}
              className="h-full w-full min-w-0 bg-transparent pl-1 tabular-nums outline-none placeholder:text-muted-foreground"
            />
          </label>
          <SubmitButton>Guardar</SubmitButton>
        </div>
        <FormMessage result={result} />
      </form>
    </TabSection>
  )
}

function ProviderLimit({
  status,
  disabled,
  onRemove
}: {
  status: SpendStatus
  disabled: boolean
  onRemove: () => void
}) {
  const name = findProvider(status.scope)?.name ?? status.scope

  return (
    <li className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-sm">
        <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
        <span className="text-muted-foreground tabular-nums">
          {formatCost(status.spent)} de {formatCost(status.amount)}
        </span>
        <RemoveButton
          label={`Quitar el límite de ${name}`}
          disabled={disabled}
          onClick={onRemove}
        />
      </div>
      <SpendBar status={status} />
    </li>
  )
}

/** Tinta mientras va bien; ámbar desde el aviso; rojo al llegar al límite. */
function SpendBar({ status }: { status: SpendStatus }) {
  const tone =
    status.percent >= 1
      ? "bg-destructive"
      : status.percent >= SITE.limits.spend.warnAt
        ? "bg-warning"
        : "bg-foreground"

  return (
    <div
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(Math.round(status.percent * 100), 100)}
      aria-label="Parte del límite usada"
      className="h-1.5 overflow-hidden rounded-full bg-muted"
    >
      <div
        className={`h-full rounded-full ${tone}`}
        style={{ width: `${Math.min(status.percent, 1) * 100}%` }}
      />
    </div>
  )
}

function RemoveButton({
  label,
  disabled,
  onClick
}: {
  label: string
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-60"
    >
      <XIcon className="size-3.5" />
    </button>
  )
}

function limitHint(status: SpendStatus, reset: string): string {
  const percent = Math.floor(status.percent * 100)
  if (status.percent >= 1) {
    return `Llegaste al límite: los modelos de pago están en pausa hasta el ${reset}.`
  }
  if (status.percent >= SITE.limits.spend.warnAt) {
    return `Vas en ${percent}%: te queda ${formatCost(status.amount - status.spent)}.`
  }
  return `Vas en ${percent}%. Te avisamos al llegar a ${formatCost(status.amount * SITE.limits.spend.warnAt)}.`
}

/** "1 de noviembre": cuando empieza el mes siguiente en la zona de la app. */
function resetDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: SITE.site.timezone,
    year: "numeric",
    month: "numeric"
  }).formatToParts(now)
  const year = Number(parts.find((part) => part.type === "year")?.value)
  const month = Number(parts.find((part) => part.type === "month")?.value)
  const next = new Intl.DateTimeFormat(SITE.site.locale, {
    month: "long",
    timeZone: "UTC"
  }).format(new Date(Date.UTC(year, month, 1)))
  return `1 de ${next}`
}
