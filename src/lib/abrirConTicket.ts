// v1 (2-ene-2027, auditoría): abre la página de conexión de banco o correo con un permiso de 10 minutos, sin llaves fijas en la web.
import { supabase } from '@/lib/supabase'

const FALLO = 'No se ha podido abrir la conexión. Inténtalo de nuevo en un momento.'

/* Hay que llamarla directamente desde el clic: la pestaña se abre antes de esperar al servidor
   para que el navegador no la bloquee. Devuelve null si todo va bien, o el mensaje a enseñar. */
export async function abrirConTicket(funcion: 'banco-auth' | 'correo-auth'): Promise<string | null> {
  const pestana = window.open('', '_blank')
  if (!pestana) return 'El navegador ha bloqueado la pestaña nueva. Permite las ventanas emergentes y vuelve a pulsar.'
  pestana.opener = null
  try {
    const { data, error } = await supabase.functions.invoke(funcion, { body: { accion: 'ticket' } })
    if (!error && data?.url) {
      pestana.location.href = data.url
      return null
    }
    // Cuando el servidor responde con fallo, el mensaje viene dentro de la respuesta.
    const cuerpo = error?.context instanceof Response ? await error.context.json().catch(() => null) : data
    pestana.close()
    return typeof cuerpo?.error === 'string' ? cuerpo.error : FALLO
  } catch {
    pestana.close()
    return FALLO
  }
}
