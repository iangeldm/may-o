import type { Skill } from "./local-skills"
import correoYAgendaSkill from "./official/correo-y-agenda/SKILL.md"
import correoYAgendaReferencesRedactarRespuestas from "./official/correo-y-agenda/references/redactar-respuestas.md"
import correoYAgendaTemplatesResumenDelDia from "./official/correo-y-agenda/templates/resumen-del-dia.md"
import crearSkillSkill from "./official/crear-skill/SKILL.md"
import crearSkillExamplesSkillBuena from "./official/crear-skill/examples/skill-buena.md"
import crearSkillReferencesGuiaDeAutoria from "./official/crear-skill/references/guia-de-autoria.md"
import dictarSkill from "./official/dictar/SKILL.md"
import dictarReferencesComandosDeVoz from "./official/dictar/references/comandos-de-voz.md"
import estudiarSkill from "./official/estudiar/SKILL.md"
import estudiarReferencesRepeticionEspaciada from "./official/estudiar/references/repeticion-espaciada.md"
import estudiarReferencesTiposDePregunta from "./official/estudiar/references/tipos-de-pregunta.md"
import estudiarTemplatesTarjetas from "./official/estudiar/templates/tarjetas.md"
import fotosYDocumentosSkill from "./official/fotos-y-documentos/SKILL.md"
import fotosYDocumentosReferencesComandosPorSistema from "./official/fotos-y-documentos/references/comandos-por-sistema.md"
import fotosYDocumentosReferencesPatronesDeNombre from "./official/fotos-y-documentos/references/patrones-de-nombre.md"
import investigarSkill from "./official/investigar/SKILL.md"
import investigarReferencesFuentesYVerificacion from "./official/investigar/references/fuentes-y-verificacion.md"
import investigarTemplatesComparativa from "./official/investigar/templates/comparativa.md"
import mantenimientoPcSkill from "./official/mantenimiento-pc/SKILL.md"
import mantenimientoPcReferencesDiagnostico from "./official/mantenimiento-pc/references/diagnostico.md"
import mantenimientoPcReferencesLimpiezaSeguraPorSistema from "./official/mantenimiento-pc/references/limpieza-segura-por-sistema.md"
import ordenarCarpetasSkill from "./official/ordenar-carpetas/SKILL.md"
import ordenarCarpetasReferencesQueNoTocar from "./official/ordenar-carpetas/references/que-no-tocar.md"
import ordenarCarpetasReferencesTiposDeArchivo from "./official/ordenar-carpetas/references/tipos-de-archivo.md"
import ordenarCarpetasTemplatesPlan from "./official/ordenar-carpetas/templates/plan.md"
import queEstabaHaciendoSkill from "./official/que-estaba-haciendo/SKILL.md"
import queEstabaHaciendoTemplatesRespuesta from "./official/que-estaba-haciendo/templates/respuesta.md"
import { skillFromFiles } from "./parse"

/*
 * Las skills que vienen con May-O (plan §12.3), en formato v2: cada una es
 * una carpeta con SKILL.md y sus guías (references/, templates/, examples/),
 * importadas como texto. Una carpeta nueva se agrega aquí, archivo por archivo
 * (Turbopack no sabe importar carpetas). docs/skills.md explica el formato.
 */

const SOURCES: Record<string, string>[] = [
  {
    "SKILL.md": ordenarCarpetasSkill,
    "references/que-no-tocar.md": ordenarCarpetasReferencesQueNoTocar,
    "references/tipos-de-archivo.md": ordenarCarpetasReferencesTiposDeArchivo,
    "templates/plan.md": ordenarCarpetasTemplatesPlan
  },
  {
    "SKILL.md": fotosYDocumentosSkill,
    "references/comandos-por-sistema.md":
      fotosYDocumentosReferencesComandosPorSistema,
    "references/patrones-de-nombre.md":
      fotosYDocumentosReferencesPatronesDeNombre
  },
  {
    "SKILL.md": correoYAgendaSkill,
    "references/redactar-respuestas.md":
      correoYAgendaReferencesRedactarRespuestas,
    "templates/resumen-del-dia.md": correoYAgendaTemplatesResumenDelDia
  },
  {
    "SKILL.md": investigarSkill,
    "references/fuentes-y-verificacion.md":
      investigarReferencesFuentesYVerificacion,
    "templates/comparativa.md": investigarTemplatesComparativa
  },
  {
    "SKILL.md": estudiarSkill,
    "references/repeticion-espaciada.md": estudiarReferencesRepeticionEspaciada,
    "references/tipos-de-pregunta.md": estudiarReferencesTiposDePregunta,
    "templates/tarjetas.md": estudiarTemplatesTarjetas
  },
  {
    "SKILL.md": dictarSkill,
    "references/comandos-de-voz.md": dictarReferencesComandosDeVoz
  },
  {
    "SKILL.md": queEstabaHaciendoSkill,
    "templates/respuesta.md": queEstabaHaciendoTemplatesRespuesta
  },
  {
    "SKILL.md": mantenimientoPcSkill,
    "references/diagnostico.md": mantenimientoPcReferencesDiagnostico,
    "references/limpieza-segura-por-sistema.md":
      mantenimientoPcReferencesLimpiezaSeguraPorSistema
  },
  {
    "SKILL.md": crearSkillSkill,
    "examples/skill-buena.md": crearSkillExamplesSkillBuena,
    "references/guia-de-autoria.md": crearSkillReferencesGuiaDeAutoria
  }
]

export const OFFICIAL_SKILLS: Skill[] = SOURCES.map((files) =>
  skillFromFiles(files, "official")
)
