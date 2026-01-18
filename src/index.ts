import 'dotenv/config'; 
import { buildServer } from './api/server';
import { registerRoutes, AppStatus } from './api/routes';
import { FileProcessor } from './core/processor';
import path from 'path';

async function bootstrap() {
  // 1. Estado compartido entre el Procesador y las Rutas (/health)
  const status: AppStatus = {
    isProcessing: false,
    totalProcessed: 0,
    startTime: undefined,
    processingTimeSeconds: undefined
  };

  // 2. servidor Fastify
  const { fastify } = buildServer();

  // 3. Registrar las rutas pasando el estado como referencia
  await registerRoutes(fastify, status);

  try {
    // 4. Iniciar el servidor
    const port = Number(process.env.PORT) || 3000;
    const address = await fastify.listen({ 
      port: port, 
      host: '0.0.0.0' // para que Docker/Kubernetes lo detecten
    });
    
    fastify.log.info(`Servidor listo en ${address}`);

    // 5. Iniciar el procesamiento del archivo de forma asíncrona
    // sin 'await' para que el servidor no se bloquee y  responda el /health
    const filePath = process.env.FILE_PATH || path.join(__dirname, '../input/CLIENTES_IN_0425.dat');
    
    const processor = new FileProcessor(filePath, (count) => {
      status.totalProcessed = count;
      status.isProcessing = true;
    });

    fastify.log.info(`Iniciando procesamiento de: ${filePath}`);
    
    status.isProcessing = true;
    status.startTime = Date.now();
    
    processor.start()
      .then(() => {
        status.isProcessing = false;
        if (status.startTime) {
          status.processingTimeSeconds = Math.floor((Date.now() - status.startTime) / 1000);
        }
        fastify.log.info('Procesamiento finalizado con éxito.');
      })
      .catch((err) => {
        status.isProcessing = false;
        if (status.startTime) {
          status.processingTimeSeconds = Math.floor((Date.now() - status.startTime) / 1000);
        }
        fastify.log.error({ err }, 'Error fatal en el procesamiento');
      });

  } catch (err) {
    fastify.log.error({ err }, 'Error al arrancar el servicio');
    process.exit(1);
  }
}

// Ejecutar el arranque
bootstrap();


