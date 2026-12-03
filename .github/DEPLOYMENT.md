# Configuración de despliegue en Cloudflare

El sitio se publica como assets estáticos del Worker `rifas` mediante Wrangler.

## Secretos requeridos en GitHub

En el repositorio, abre **Settings → Secrets and variables → Actions** y crea estos secretos del repositorio:

- `CLOUDFLARE_API_TOKEN`: token de Cloudflare con permiso **Workers Scripts: Edit** para la cuenta correspondiente.
- `CLOUDFLARE_ACCOUNT_ID`: ID de la cuenta Cloudflare donde existe el Worker `rifas`.

No guardes el token en archivos, commits, variables públicas ni en `config.js`.

## Flujo

Cada push a `main` ejecuta `.github/workflows/deploy-cloudflare.yml`. Wrangler publica los archivos incluidos por `.assetsignore` en el Worker `rifas`.

La configuración `wrangler.toml` mantiene habilitado `workers.dev`; el sitio queda disponible en el subdominio del Worker. Los directorios internos, migraciones SQL y pruebas no se publican como assets.

## Verificación posterior

En GitHub → Actions, confirma que **Deploy Rifas to Cloudflare Workers** termina en verde. Luego verifica el deployment más reciente del Worker y abre el sitio en una ventana privada para evitar caché local.
