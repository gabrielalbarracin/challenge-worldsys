# Challenge Backend - Procesamiento de Archivos de Gran Volumen

Solución para procesar archivos de gran tamaño (1GB+) con registros de clientes e insertarlos en SQL Server, manteniendo el servicio disponible durante todo el procesamiento.

## Requisitos Previos

- Node.js 20 o superior
- Docker y Docker Compose
- SQL Server (puede ejecutarse vía Docker)

## Instalación y Configuración

### 1. Instalar dependencias

```bash
npm install
```

### 2. Configurar variables de entorno

Crear archivo `.env` en la raíz del proyecto:

```env
PORT=3000
NODE_ENV=development

DB_USER=sa
DB_PASSWORD=YourStrongPassword123!
DB_HOST=localhost
DB_PORT=1433
DB_NAME=master

FILE_PATH=./input/CLIENTES_IN_0425.dat
```

### 3. Levantar SQL Server con Docker

```bash
docker-compose up -d sqlserver
```

Esperar aproximadamente 30 segundos a que SQL Server inicie completamente.

### 4. Crear las tablas en SQL Server

Conectarse a SQL Server (Azure Data Studio, SQL Server Management Studio, o cualquier cliente SQL) y ejecutar el script:

```bash
sqlcmd -S localhost -U sa -P YourStrongPassword123! -i sql/script_tablas.sql
```

O abrir `sql/script_tablas.sql` en Azure Data Studio y ejecutarlo manualmente.

### 5. Generar archivo de prueba (opcional)

```bash
npm run generate-file
```

Esto generará un archivo de prueba en `input/CLIENTES_IN_0425.dat`. Por defecto genera 10,000,000 de registros. Puedes modificar la cantidad en `scripts/generateFile.ts`.

## Ejecución

### Modo desarrollo (con hot-reload)

```bash
npm run dev
```

### Modo producción

```bash
npm run build
npm start
```

### Con Docker Compose (completo)

```bash
docker-compose up --build
```

Esto levantará tanto SQL Server como la aplicación en contenedores.

## Verificación

Una vez iniciado el servicio, verificar el estado:

```bash
curl http://localhost:3000/health
```

El endpoint `/health` retorna información sobre:
- Estado del servicio
- Progreso del procesamiento (registros insertados)
- Tiempo de procesamiento
- Uso de memoria y CPU

## Estructura del Proyecto

```
challenge-backend/
├── src/
│   ├── api/           # Servidor Fastify y rutas HTTP
│   ├── core/          # Lógica de procesamiento (parser, processor)
│   ├── database/      # Conexión y operaciones con SQL Server
│   └── index.ts       # Punto de entrada
├── scripts/
│   └── generateFile.ts # Generador de archivos de prueba
├── sql/
│   └── script_tablas.sql # Script de creación de tablas
├── input/             # Directorio para archivos de entrada
└── dist/              # Código compilado (generado)
```

## Arquitectura y Decisiones Técnicas

### Fastify

Elegido por su bajo overhead y eficiencia en el manejo de recursos, ideal para entornos con límites estrictos de RAM (256Mi). Permite mantener el servicio disponible incluso durante el procesamiento intensivo.

### Streaming y Backpressure

Se utilizó `fs.createReadStream` junto con el módulo `readline` para procesar el archivo línea por línea. Esto evita cargar el archivo completo (1GB+) en memoria, cumpliendo con las restricciones de recursos del entorno Kubernetes.

El procesamiento implementa backpressure: cuando se está insertando un batch en la base de datos, se pausa la lectura del archivo (`rl.pause()`), y se reanuda (`rl.resume()`) una vez completada la inserción. Esto previene el desbordamiento de memoria.

### Bulk Insert

Las inserciones se realizan en lotes (batches) de 1,000 registros para optimizar la comunicación con SQL Server. Cada batch se inserta mediante `bulk()` de la librería `mssql`, que es mucho más eficiente que insertar registro por registro.

### Pool de Conexiones

Se mantiene un pool de conexiones persistente a SQL Server, reutilizado entre batches, evitando el overhead de crear nuevas conexiones en cada inserción.

## Resiliencia y Manejo de Errores

### Líneas Corruptas

El sistema identifica y descarta líneas que no cumplen con el formato esperado o contienen datos inválidos (fechas incorrectas, DNIs inválidos, campos fuera de rango). Estas líneas se guardan en un archivo `.err` (ej: `CLIENTES_IN_0425.err`) para auditoría posterior, incluyendo el número de línea y el contenido original.

### Validación de Esquema

Se implementó un parser  que valida:
- Formato de fecha (MM/DD/YYYY)
- Rango válido de fechas (1900-2100)
- DNI numérico y positivo
- Longitudes de campos (NombreCompleto <= 100 caracteres, Estado <= 10)
- Valores booleanos correctos

Solo los datos que pasan todas las validaciones llegan a la base de datos.

### Manejo de Duplicados

El sistema detecta violaciones de la constraint UNIQUE en el campo DNI. En caso de error por duplicado, el batch completo se registra como error y el procesamiento continúa con el siguiente batch, evitando que un registro duplicado detenga todo el proceso.

### Monitoreo

El endpoint `/health` expone métricas en tiempo real:
- Estado del procesamiento (activo/finalizado)
- Cantidad de registros insertados
- Tiempo transcurrido de procesamiento
- Uso de memoria (heap, RSS)
- Uso de CPU (tiempo de usuario y sistema)
- Uptime del servicio

## Escalabilidad: Procesamiento de Archivos de 5GB o Más

La arquitectura actual está diseñada para procesar archivos de 1GB sin problemas de memoria. Para escalar a archivos de 5GB o 10GB, la solución seguirá funcionando sin romper la memoria, pero el tiempo de procesamiento aumentará proporcionalmente.

Para optimizar el rendimiento en archivos más grandes, se pueden implementar las siguientes mejoras:

### Worker Threads

Dividir el archivo en partes y procesarlas en paralelo utilizando múltiples hilos de CPU. Cada worker procesaría un segmento del archivo de forma independiente, insertando en la misma base de datos. Esto aprovecharía mejor los recursos disponibles en entornos con múltiples cores.

### Tablas Temporales (Staging)

Realizar el Bulk Insert en una tabla Staging sin índices ni restricciones UNIQUE, y luego mover los datos a la tabla final mediante un procedimiento almacenado. Esto acelera  la inserción masiva, ya que SQL Server no necesita validar constraints durante la inserción inicial. El procedimiento almacenado puede manejar duplicados y validaciones en una segunda pasada.

### Partitioning

Si la tabla crece significativamente, implementar particionamiento en SQL Server por `FechaIngreso` para mantener las consultas rápidas. Esto permite que SQL Server procese solo las particiones relevantes en lugar de escanear toda la tabla.

### Procesamiento Asíncrono con Cola

Para archivos muy grandes, se puede implementar un sistema de colas (ej: RabbitMQ) donde el servicio recibe el archivo, lo divide en chunks, y los encola para procesamiento asíncrono. Esto permite procesar múltiples archivos en paralelo y distribuir la carga.

## Formato del Archivo de Entrada

Cada línea del archivo debe tener el siguiente formato, separado por `|`:

```
<nombre>|<apellido>|<dni>|<estado>|<fechaIngreso>|<esPep>|<esSujetoObligado>
```

Ejemplo:
```
María|Gómez|45678901|Activo|11/13/2021|true|false
Carlos|Pérez|32165498|Inactivo|12/25/2020|false|true
```

## Scripts Disponibles

- `npm run dev`: Inicia el servidor en modo desarrollo con hot-reload
- `npm run build`: Compila TypeScript a JavaScript
- `npm start`: Ejecuta la aplicación compilada
- `npm run generate-file`: Genera un archivo de prueba con datos aleatorios
- `npm run lint`: Ejecuta el linter (si está configurado)

## Troubleshooting

### Error de conexión a SQL Server

Verificar que SQL Server esté corriendo:
```bash
docker ps
```

Verificar que el puerto 1433 esté disponible:
```bash
netstat -an | findstr 1433
```

### El servicio no responde a /health

Verificar que el servicio esté corriendo y que el puerto 3000 no esté ocupado por otro proceso.

### Archivo no encontrado

Verificar que el archivo exista en la ruta especificada en `FILE_PATH` del `.env`.

### Errores de memoria

Si se excede la memoria disponible, reducir el tamaño del batch en `src/core/processor.ts` (variable `batchSize`).

## Autor 
Gabriel Albarracin.

