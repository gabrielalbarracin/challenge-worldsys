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

export async function insertBatch(clientes: any[]) {
    const pool = await getPool();
    const table = new sql.Table('Clientes'); // Nombre de la tabla

    // Definisión de  columnas 
    table.columns.add('NombreCompleto', sql.NVarChar(100), { nullable: false });
    table.columns.add('DNI', sql.BigInt, { nullable: false });
    table.columns.add('Estado', sql.VarChar(10), { nullable: false });
    table.columns.add('FechaIngreso', sql.Date, { nullable: false });
    table.columns.add('EsPEP', sql.Bit, { nullable: false });
    table.columns.add('EsSujetoObligado', sql.Bit, { nullable: true });
    table.columns.add('FechaCreacion', sql.DateTime, { nullable: false });

    // Agregar filas al batch
    clientes.forEach(c => {
        table.rows.add(
            `${c.nombre} ${c.apellido}`, 
            c.dni, 
            c.estado, 
            c.fechaIngreso, 
            c.esPep, 
            c.esSujetoObligado, 
            new Date()
        );
    });

    // Inserción masiva
    const request = new sql.Request(pool);
    return request.bulk(table);
}
