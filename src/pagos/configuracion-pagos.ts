// Configuracion del cobro con Mercado Pago y de los correos. Todo sale de
// variables de entorno (ver .env.ejemplo). Nunca se imprimen los valores
// secretos: los errores solo nombran la variable que falta.

export interface ConfiguracionPagos {
  accessToken: string;            // MP_ACCESS_TOKEN (secreto)
  webhookSecret: string;          // MP_WEBHOOK_SECRET (secreto), firma de las notificaciones
  urlSitio: string;               // URL_SITIO sin "/" final, p. ej. https://dicom.mx
  correoPedidos: string | null;   // CORREO_PEDIDOS: a donde llega el aviso de pedido pagado
  resendApiKey: string | null;    // RESEND_API_KEY (secreto)
  correoRemitente: string | null; // CORREO_REMITENTE, p. ej. "DICOM <pedidos@dicom.mx>"
  modoPrueba: boolean;            // credenciales de prueba (token TEST-...)
}

const REQUERIDAS = ['MP_ACCESS_TOKEN', 'MP_WEBHOOK_SECRET', 'URL_SITIO'] as const;

const valor = (env: Record<string, string | undefined>, nombre: string): string | null => {
  const v = env[nombre]?.trim();
  return v ? v : null;
};

export function leerConfiguracionPagos(
  env: Record<string, string | undefined> = process.env,
): ConfiguracionPagos {
  const faltan = REQUERIDAS.filter((n) => !valor(env, n));
  if (faltan.length > 0) {
    throw new Error(`Faltan variables de entorno para cobrar con Mercado Pago: ${faltan.join(', ')}`);
  }
  const urlSitio = valor(env, 'URL_SITIO')!.replace(/\/+$/, '');
  let protocolo: string;
  try {
    protocolo = new URL(urlSitio).protocol;
  } catch {
    throw new Error('URL_SITIO no es una dirección válida (ejemplo: https://dicom.mx)');
  }
  if (protocolo !== 'https:' && protocolo !== 'http:') {
    throw new Error('URL_SITIO debe empezar con https://');
  }
  const accessToken = valor(env, 'MP_ACCESS_TOKEN')!;
  return {
    accessToken,
    webhookSecret: valor(env, 'MP_WEBHOOK_SECRET')!,
    urlSitio,
    correoPedidos: valor(env, 'CORREO_PEDIDOS'),
    resendApiKey: valor(env, 'RESEND_API_KEY'),
    correoRemitente: valor(env, 'CORREO_REMITENTE'),
    modoPrueba: accessToken.startsWith('TEST-'),
  };
}
