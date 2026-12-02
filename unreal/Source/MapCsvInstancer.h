// Coloca los árboles del mapa (MapaImport/arboles.csv) como instancias de mallas, un componente por tipo de árbol.
// Uso: arrastrar el actor al nivel, asignar (opcional) una malla a cada tipo y pulsar "Importar Instancias".
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "MapCsvInstancer.generated.h"

class UStaticMesh;
class UMaterialInterface;

UCLASS()
class AMapCsvInstancer : public AActor
{
	GENERATED_BODY()

public:
	AMapCsvInstancer();

	/** CSV con columnas Tipo,X,Y,Z,Giro,Escala,R,G,B (cm). Relativo a la carpeta del proyecto. */
	UPROPERTY(EditAnywhere, Category = "Mapa", meta = (FilePathFilter = "csv", RelativeToGameDir))
	FFilePath CsvFile;

	/** Malla para cada tipo. Los tipos sin malla usan la malla provisional (cono). */
	UPROPERTY(EditAnywhere, Category = "Mapa")
	TMap<FName, TObjectPtr<UStaticMesh>> MeshPerType;

	/** Malla provisional para los tipos sin malla asignada. */
	UPROPERTY(EditAnywhere, Category = "Mapa")
	TObjectPtr<UStaticMesh> PlaceholderMesh;

	/** Material para la malla provisional (opcional). Recibe el color de la imagen en PerInstanceCustomData 0..2. */
	UPROPERTY(EditAnywhere, Category = "Mapa")
	TObjectPtr<UMaterialInterface> PlaceholderMaterial;

	/** Altura en cm que se da a la malla provisional con escala 1 (el cono de Unreal mide 100 cm). */
	UPROPERTY(EditAnywhere, Category = "Mapa")
	float PlaceholderHeightCm = 1600.f;

	/** Multiplicador de escala para todas las mallas reales. */
	UPROPERTY(EditAnywhere, Category = "Mapa")
	float ScaleMultiplier = 1.f;

	/** Recalcula la altura de cada árbol lanzando un rayo vertical contra el terreno. */
	UPROPERTY(EditAnywhere, Category = "Mapa")
	bool bSnapToGround = true;

	/** Distancia (cm) a la que dejan de dibujarse. 0 = siempre. */
	UPROPERTY(EditAnywhere, Category = "Mapa")
	int32 CullDistance = 0;

	/** Lee el CSV y crea las instancias (borra las anteriores). */
	UFUNCTION(CallInEditor, Category = "Mapa")
	void ImportInstances();

	/** Borra todas las instancias creadas. */
	UFUNCTION(CallInEditor, Category = "Mapa")
	void ClearInstances();
};
