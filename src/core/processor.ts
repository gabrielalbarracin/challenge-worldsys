import fs from 'fs';
import readline from 'readline';
import { parseLine, Cliente } from './parser';
import { insertBatch } from '../database/db';

export class FileProcessor {
    private batchSize = 10000;
    private currentBatch: Array<Cliente & { lineNumber: number }> = [];
    private totalProcessed = 0;
    private totalErrors = 0;
    private totalDuplicates = 0;
    private errorLogPath: string;
    private errorLogStream: fs.WriteStream | null = null;
    private startTime: number = 0;

    constructor(private filePath: string, private onProgress: (count: number) => void) {
        this.errorLogPath = this.filePath.replace(/\.dat$/, '.err');
    }

    async start(){
        this.startTime = Date.now();
        this.errorLogStream = fs.createWriteStream(this.errorLogPath, { flags: 'a' });
        
        console.log('Iniciando procesamiento con Doble Filtrado...');
        console.log(`Archivo: ${this.filePath} | Batch: ${this.batchSize}`);

        const fileStream = fs.createReadStream(this.filePath);
        const rl = readline.createInterface({
            input: fileStream,
            crlfDelay: Infinity
        });

        let lineNumber = 0;
        let batchNumber = 0;

        for await (const line of rl) {
            lineNumber++;
            const parsed = parseLine(line);

            if (parsed) {
                this.currentBatch.push({ ...parsed, lineNumber });
            } else {
                this.totalErrors++;
                this.errorLogStream.write(`Línea ${lineNumber}: Formato inválido | ${line}\n`);
            }

            if (this.currentBatch.length >= this.batchSize) {
                rl.pause();
                await this.processCurrentBatch(++batchNumber);
                this.currentBatch = [];
                rl.resume();
            }
        }

        if (this.currentBatch.length > 0) {
            await this.processCurrentBatch(++batchNumber);
        }

        this.finalize();
    }

    private async processCurrentBatch(batchNumber: number) {
        const batchStartLine = this.currentBatch[0]?.lineNumber;
        const batchEndLine = this.currentBatch[this.currentBatch.length - 1]?.lineNumber;

        try {
            //FILTRO 1: Duplicados internos
            const uniqueMap = new Map<number, Cliente & { lineNumber: number }>();
            const internalDuplicates: Array<{ cliente: any; lineNumber: number }> = [];

            for (const record of this.currentBatch) {
                if (uniqueMap.has(record.dni)) {
                    internalDuplicates.push({ cliente: record, lineNumber: record.lineNumber });
                } else {
                    uniqueMap.set(record.dni, record);
                }
            }

            const uniqueBatch = Array.from(uniqueMap.values());

            // FILTRO 2: Persistencia contra la DB 
            const result = await insertBatch(uniqueBatch);
            
            this.totalProcessed += result.inserted;
            const totalBatchDuplicates = internalDuplicates.length + result.dbDuplicates.length;
            this.totalDuplicates += totalBatchDuplicates;

            // LOG CENTRALIZADO
            if (totalBatchDuplicates > 0) {
                // Juntamos ambos arrays de duplicados
                const allDuplicates = [...internalDuplicates, ...result.dbDuplicates];
                
                // Escritura asíncrona al stream para no bloquear
                for (const dup of allDuplicates) {
                    this.errorLogStream?.write(
                        `[DUPLICADO] DNI: ${dup.cliente.dni} - Línea: ${dup.lineNumber}\n`
                    );
                }
            }

            // Progreso en consola
            const elapsed = Math.floor((Date.now() - this.startTime) / 1000);
            const rate = Math.floor(this.totalProcessed / (elapsed || 1));
            console.log(`✓ Batch ${batchNumber} (L${batchStartLine}-${batchEndLine}): Insertados: ${result.inserted} | Duplicados: ${totalBatchDuplicates} | Total Insertados: ${this.totalProcessed} | ${rate} reg/s`);
            
            this.onProgress(this.totalProcessed);

        } catch (error: any) {
            console.error(`✗ Error crítico en batch ${batchNumber}:`, error.message);
            this.totalErrors += this.currentBatch.length;
            this.errorLogStream?.write(`\n[ERROR CRÍTICO] Batch ${batchNumber} falló: ${error.message}\n---\n`);
        }
    }

    private finalize() {
        if (this.errorLogStream) this.errorLogStream.end();

        const duration = (Date.now() - this.startTime) / 1000;
        const memory = process.memoryUsage();

        console.log('\n=== PROCESAMIENTO FINALIZADO (DOBLE FILTRADO) ===');
        console.log(`Tiempo total: ${Math.floor(duration / 60)}m ${Math.floor(duration % 60)}s`);
        console.log(`Insertados exitosamente: ${this.totalProcessed}`);
        console.log(`Duplicados identificados: ${this.totalDuplicates}`);
        console.log(`Líneas corruptas: ${this.totalErrors}`);
        console.log(`Velocidad promedio: ${(this.totalProcessed / duration).toFixed(2)} reg/s`);
        
        console.log('\n=== SALUD DEL SISTEMA ===');
        console.log(`Heap Usado: ${(memory.heapUsed / 1024 / 1024).toFixed(2)} MB`);
        console.log(`RSS (Total): ${(memory.rss / 1024 / 1024).toFixed(2)} MB`);
        
        if (this.totalErrors > 0 || this.totalDuplicates > 0) {
            console.log(`Log detallado en: ${this.errorLogPath}`);
        }
        console.log('================================================\n');
    }
}
