"use client"

import Link from "next/link"
import {
  BookOpenIcon,
  ChevronDownIcon,
  FileCode2Icon,
  PackageIcon,
  PlugIcon,
  PlusIcon
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"
import { SITE } from "@/config/site"

/** El botón "+ Agregar": crear skill, conectar MCP, crear extensión o YAML. */
export function AddMenu({ onConnect }: { onConnect: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-foreground pr-2.5 pl-3 text-sm font-medium text-background transition-opacity hover:opacity-85">
        <PlusIcon className="size-4" />
        Agregar
        <ChevronDownIcon className="size-3.5 opacity-70" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-64 rounded-xl p-1"
      >
        <DropdownMenuItem asChild>
          <Link href={`${SITE.routes.extensions}/new?kind=skill`}>
            <BookOpenIcon />
            <AddOption
              title="Crear skill"
              text="Instrucciones con su comando /"
            />
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onConnect}>
          <PlugIcon />
          <AddOption
            title="Conectar servidor MCP"
            text="Herramientas de un servidor remoto"
          />
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`${SITE.routes.extensions}/new`}>
            <PackageIcon />
            <AddOption
              title="Crear extensión"
              text="Varias skills y servidores juntos"
            />
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={`${SITE.routes.extensions}/new?mode=code`}>
            <FileCode2Icon />
            <AddOption
              title="Desde código YAML"
              text="Pega o escribe el manifiesto"
            />
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function AddOption({ title, text }: { title: string; text: string }) {
  return (
    <span className="flex flex-col">
      <span className="font-medium">{title}</span>
      <span className="text-xs text-muted-foreground">{text}</span>
    </span>
  )
}
