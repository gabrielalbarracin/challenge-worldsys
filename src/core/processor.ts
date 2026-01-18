import fs from 'fs';
import readline from 'readline';
import path from 'path';
import { parseLine, Cliente } from './parser';
import { insertBatch } from '../database/db';

export class FileProcessor {
    private batchSize = 1000;
    private currentBatch: Cliente[] = [];
    private totalProcessed = 0;
    private totalErrors = 0;
    private errorLogPath: string;
    private errorLogStream: fs.WriteStream | null = null;
    private startTime: number = 0;

    constructor(private filePath: string, private onProgress: (count: number) => void) {
        this.errorLogPath = this.filePath.replace(/\.dat$/, '.err');
    }

    async start(){
        this.startTime = Date.now();
        this.errorLogStream = fs.createWriteStream(this.errorLogPath, { flags: 'a' });
        console.time('Tiempo de procesamiento');

        // Stream de lectura 
        const fileStream = fs.createReadStream(this.filePath);

        //readline para linea por linea 
        const rl = readline.createInterface({
            input: fileStream,
            crlfDelay: Infinity // Manejar saltos de línea 
        });

        let lineNumber = 0;

        // Iterar sobre cada línea 
        for await (const line of rl) {
            lineNumber++;
            const parsed = parseLine(line);

            if (parsed) {
                this.currentBatch.push(parsed);
                this.totalProcessed++;
            } else {
                this.totalErrors++;
                if (this.errorLogStream) {
                    this.errorLogStream.write(`Línea ${lineNumber}: ${line}\n`);
                }
            }

            // manejo de Batches y Backpresure
            if (this.currentBatch.length >= this.batchSize) {
                rl.pause(); // pausa allectura de disco

                try {
                    await insertBatch(this.currentBatch);
                    this.onProgress(this.totalProcessed); // informamos al server 
                } catch (error) {
                    console.error('Error en el bulk Insert: ', error);
                }

                this.currentBatch = []; // Vaciar array para liberar memoria
                rl.resume(); // reanuda la lectura 
            }
        }

        // procesar los que no llegaron a 1000
        if (this.currentBatch.length > 0) {
            await insertBatch(this.currentBatch);
        }

        if (this.errorLogStream) {
            this.errorLogStream.end();
        }

        console.timeEnd('Tiempo de procesamiento');
        console.log(`Finalizado. Procesados: ${this.totalProcessed}, Errores: ${this.totalErrors}`);
        if (this.totalErrors > 0) {
            console.log(`Líneas corruptas guardadas en: ${this.errorLogPath}`);
        }
    }

}



