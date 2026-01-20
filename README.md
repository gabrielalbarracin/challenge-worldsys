# Challenge Backend - Procesamiento de Archivos de Gran Volumen

Solución de alto rendimiento para procesar archivos de gran tamaño (1GB+) con registros de clientes e insertarlos en SQL Server de forma proactiva, manteniendo el servicio disponible y optimizando el uso de recursos.

## 🚀 Performance Actual
- **Velocidad promedio**: ~2,570 registros/segundo.
- **Tiempo estimado (1GB)**: ~48 minutos para 10 millones de registros (en entorno local).
- **Uso de Memoria**: Estable bajo los 100MB (Heap) gracias a Streams y Backpressure.

## 📘 Arquitectura Proactiva (Doble Filtrado)
A diferencia de un enfoque reactivo basado en el manejo de errores (lento y costoso), esta solución implementa una estrategia **proactiva** para garantizar la continuidad del procesamiento:

### 1. Filtro en Memoria (Node.js)
Antes de tocar la base de datos, el `FileProcessor` limpia el batch actual (10,000 registros) usando un `Map` ($O(n)$). Esto elimina duplicados internos del archivo de entrada, reduciendo el tráfico de red innecesario.

### 2. Filtro en SQL Server (Lógica de Conjuntos)
Se utiliza una tabla de **Staging Permanente** optimizada con índices. El flujo es:
1. `Bulk Insert` a staging (operación de máxima velocidad).
2. `INSERT INTO Clientes ... SELECT ... WHERE NOT EXISTS`.
   Esta operación lógica evita disparar excepciones catastróficas (Error 2627), permitiendo que SQL Server procese el filtrado en milisegundos a nivel de motor.

## Instalación y Configuración

### 1. Instalar dependencias
```bash
npm install
```

### 3. Configuración (.env)
```env
PORT=3000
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

### 4. Preparación de Base de Datos
Conectarse a SQL Server y ejecutar el script para crear las tablas (incluyendo la de Staging):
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
npm run dev      # Hot-reload
npm run build && npm start # Producción
```

### Con Docker Compose (Completo)
```bash
docker-compose up --build
```

## 📊 Verificación y Monitoreo
El endpoint `/health` expone métricas en tiempo real sin bloquear el procesamiento:
```bash
curl http://localhost:3000/health
```
Retorna: estado del servicio, registros insertados/duplicados, uso de memoria (Heap, RSS), CPU y velocidad actual.

## 📂 Estructura del Proyecto
```
challenge-backend/
├── src/
│   ├── api/           # Servidor Fastify y rutas HTTP
│   ├── core/          # Lógica de procesamiento (Doble Filtrado)
│   ├── database/      # Persistencia resiliente (Bulk + Conjuntos)
│   └── index.ts       # Punto de entrada
├── scripts/
│   └── generateFile.ts # Generador de archivos de prueba
├── sql/
│   └── script_tablas.sql # Script de tablas (Principal + Staging)
├── input/             # Directorio para archivos de entrada
└── dist/              # Código compilado
```

## Decisiones Técnicas
- **Streaming y Backpressure**: Uso de `fs.createReadStream` y `readline` con `rl.pause()/resume()` para procesar archivos de 5GB+ con RAM limitada (256Mi).
- **Eliminación de Tablas Temporales (#)**: Para evitar la pérdida de contexto de sesión en el pool de conexiones.
- **Filtrado Híbrido para Auditoría y Performance**: Se utilizan cláusulas `IN` divididas en chunks de 2000 para **identificar y loguear** duplicados externos individualmente. Complementariamente, se utiliza la lógica `WHERE NOT EXISTS` en la inserción final desde Staging para garantizar una persistencia **atómica y libre de excepciones**.
- **Integridad y Auditoría**: Los duplicados se identifican individualmente en `CLIENTES_IN_0425.err` con el formato: `[DUPLICADO] DNI: XXXXXXXX - Línea: XXX`.

## 🚀 Escalabilidad Futura
Para escalar a archivos 5x o 10x más grandes:
- **Worker Threads**: Procesamiento en paralelo de segmentos del archivo.
- **Partitioning**: Implementar particionamiento en SQL Server por `FechaIngreso`.
- **Procesamiento con Colas**: Integrar RabbitMQ/Kafka para desacoplar la ingesta de la persistencia.

## 📄 Formato del Archivo
Separado por `|`: `<nombre>|<apellido>|<dni>|<estado>|<fechaIngreso>|<esPep>|<esSujetoObligado>`

## 🔍 Troubleshooting
- **Error de conexión**: Verificar Docker (`docker ps`) y puerto 1433.
- **Memoria**: Si se excede el límite, reducir `batchSize` en `FileProcessor`.

## Autor 
Gabriel Albarracin.
