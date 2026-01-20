-- Crear la tabla para los registros de clientes
CREATE TABLE Clientes (
    ClienteID INT IDENTITY(1,1) PRIMARY KEY, 
    NombreCompleto NVARCHAR(100) NOT NULL,
    DNI BIGINT NOT NULL,
    Estado VARCHAR(10) NOT NULL,
    FechaIngreso DATE NOT NULL,
    EsPEP BIT NOT NULL,
    EsSujetoObligado BIT NULL,
    FechaCreacion DATETIME NOT NULL DEFAULT GETDATE(),
    
    -- Índice para mejorar búsquedas por DNI
    CONSTRAINT UC_Cliente_DNI UNIQUE (DNI)
);

-- Tabla permanente de staging para procesamiento de batches
CREATE TABLE ClientesStaging (
    NombreCompleto NVARCHAR(100) NOT NULL,
    DNI BIGINT NOT NULL,
    Estado VARCHAR(10) NOT NULL,
    FechaIngreso DATE NOT NULL,
    EsPEP BIT NOT NULL,
    EsSujetoObligado BIT NULL,
    FechaCreacion DATETIME NOT NULL
);

-- Índice para optimizar el JOIN en MERGE (búsqueda por DNI)
CREATE INDEX IX_ClientesStaging_DNI ON ClientesStaging(DNI);


-- Tabla de control para Resiliencia (Checkpointing)
/*CREATE TABLE ProcesamientoControl (
    ArchivoNombre VARCHAR(255) PRIMARY KEY,
    UltimaLineaProcesada INT NOT NULL,
    FechaActualizacion DATETIME NOT NULL DEFAULT GETDATE()
);*/

