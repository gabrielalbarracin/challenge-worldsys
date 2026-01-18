import { FastifyInstance } from 'fastify';

// Definimos una interfaz para el estado que queremos compartir
export interface AppStatus {
  isProcessing: boolean;
  totalProcessed: number;
  startTime?: number;
  processingTimeSeconds?: number;
}

// El estado lo paso   como referencia para que sea reactivo
export const registerRoutes = async (fastify: FastifyInstance, status: AppStatus) => {
  
  // Endpoint /health:
  fastify.get('/health', async (request, reply) => {
    const memoryUsage = process.memoryUsage();
    const cpuUsage = process.cpuUsage();
    const uptime = process.uptime();
    
    // Calcular tiempo de procesamiento si está activo
    let processingTimeSeconds: number | undefined;
    if (status.isProcessing && status.startTime) {
      processingTimeSeconds = Math.floor((Date.now() - status.startTime) / 1000);
    } else if (status.processingTimeSeconds !== undefined) {
      processingTimeSeconds = status.processingTimeSeconds;
    }
    
    return {
      status: 'UP',
      timestamp: new Date().toISOString(),
      service: 'worldsys-processor',
      processing_info: {
        active: status.isProcessing,
        records_inserted: status.totalProcessed,
        processing_time_seconds: processingTimeSeconds,
      },
      system_health: {
        memory: {
          heap_used: `${(memoryUsage.heapUsed / 1024 / 1024).toFixed(2)} MB`,
          heap_total: `${(memoryUsage.heapTotal / 1024 / 1024).toFixed(2)} MB`,
          rss: `${(memoryUsage.rss / 1024 / 1024).toFixed(2)} MB`,
        },
        cpu: {
          user_microseconds: cpuUsage.user,
          system_microseconds: cpuUsage.system,
          uptime_seconds: Math.floor(uptime),
        }
      }
    };
  });
};


