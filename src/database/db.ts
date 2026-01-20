import sql from 'mssql';

const dbConfig: sql.config = {
    user: process.env.DB_USER || 'sa',
    password: process.env.DB_PASSWORD || '',
    server: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '1433'),
    database: process.env.DB_NAME || 'master',
    options: {
        encrypt: false,
        trustServerCertificate: true
    }
};

let pool: sql.ConnectionPool | null = null;

async function getPool(): Promise<sql.ConnectionPool> {
    if (!pool) {
        pool = new sql.ConnectionPool(dbConfig);
        await pool.connect();
    }
    return pool;
}

//Detecta qué DNIs del batch ya existen en la tabla Clientes. Usa chunks de 2000
async function detectExistingDNIs(pool: sql.ConnectionPool, dnis: number[]): Promise<Set<number>> {
    if (dnis.length === 0) return new Set();
    
    const existingDNIs = new Set<number>();
    const chunkSize = 2000;
    
    for (let i = 0; i < dnis.length; i += chunkSize) {
        const chunk = dnis.slice(i, i + chunkSize);
        const dnisList = chunk.join(',');
        
        // Operación asíncrona - No bloquea el event loop
        const result = await pool.request().query(`
            SELECT DNI FROM Clientes WHERE DNI IN (${dnisList})
        `);
        
        result.recordset.forEach(row => existingDNIs.add(Number(row.DNI)));
    }
    
    return existingDNIs;
}

export interface InsertBatchResult {
    inserted: number;
    dbDuplicates: Array<{ cliente: any; lineNumber: number }>;
}

// Persistencia resiliente: Filtra contra DB e inserta solo nuevos.
export async function insertBatch(clientes: Array<any & { lineNumber: number }>): Promise<InsertBatchResult> {
    const pool = await getPool();
    
    // Detectar cuáles ya existen en la DB
    const dnis = clientes.map(c => c.dni);
    const existingDNIsSet = await detectExistingDNIs(pool, dnis);

    const nuevosClientes: any[] = [];
    const dbDuplicates: any[] = [];

    // Separar usando el Set
    for (const c of clientes) {
        if (existingDNIsSet.has(c.dni)) {
            dbDuplicates.push({ cliente: c, lineNumber: c.lineNumber });
        } else {
            nuevosClientes.push(c);
        }
    }

    // Bulk Insert solo para los nuevos
    if (nuevosClientes.length > 0) {
        const table = new sql.Table('ClientesStaging');
        table.columns.add('NombreCompleto', sql.NVarChar(100), { nullable: false });
        table.columns.add('DNI', sql.BigInt, { nullable: false });
        table.columns.add('Estado', sql.VarChar(10), { nullable: false });
        table.columns.add('FechaIngreso', sql.Date, { nullable: false });
        table.columns.add('EsPEP', sql.Bit, { nullable: false });
        table.columns.add('EsSujetoObligado', sql.Bit, { nullable: true });
        table.columns.add('FechaCreacion', sql.DateTime, { nullable: false });

        const now = new Date();
        for (const c of nuevosClientes) {
            table.rows.add(
                `${c.nombre} ${c.apellido}`, c.dni, c.estado, 
                c.fechaIngreso, c.esPep, c.esSujetoObligado, now
            );
        }

        const request = pool.request();
        await request.query('TRUNCATE TABLE ClientesStaging');
        await request.bulk(table);
        
        // Insert final usando WHERE NOT EXISTS por seguridad
        await request.query(`
            INSERT INTO Clientes (NombreCompleto, DNI, Estado, FechaIngreso, EsPEP, EsSujetoObligado, FechaCreacion)
            SELECT s.NombreCompleto, s.DNI, s.Estado, s.FechaIngreso, s.EsPEP, s.EsSujetoObligado, s.FechaCreacion
            FROM ClientesStaging s
            WHERE NOT EXISTS (SELECT 1 FROM Clientes c WHERE c.DNI = s.DNI);
            TRUNCATE TABLE ClientesStaging;
        `);
    }

    return {
        inserted: nuevosClientes.length,
        dbDuplicates
    };
}
