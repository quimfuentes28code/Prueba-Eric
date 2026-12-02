// Cámara de vuelo libre sin colisiones (modo noclip / "god mode"), equivalente a los controles de la versión web.
// No necesita configurar Input Actions: lee el teclado y el ratón directamente.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Pawn.h"
#include "NoclipPawn.generated.h"

class UCameraComponent;

UCLASS()
class ANoclipPawn : public APawn
{
	GENERATED_BODY()

public:
	ANoclipPawn();
	virtual void Tick(float DeltaSeconds) override;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Vuelo")
	TObjectPtr<UCameraComponent> Camera;

	/** Velocidad base en cm/s (5000 = 50 m/s). La rueda del ratón la sube y baja. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Vuelo", meta = (ClampMin = "100"))
	float BaseSpeed = 5000.f;

	/** Multiplicador con Shift. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Vuelo")
	float TurboMultiplier = 4.f;

	/** Multiplicador con Alt. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Vuelo")
	float SlowMultiplier = 0.25f;

	/** Cuánto tarda en alcanzar la velocidad (más alto = más inmediato). */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Vuelo")
	float Responsiveness = 8.f;

	/** Grados por unidad de movimiento del ratón. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Vuelo")
	float MouseSensitivity = 1.f;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Vuelo")
	bool bInvertY = false;

	/** Punto de la vista general (tecla V). Por defecto, sobre el sur del mapa mirando al centro. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Vuelo")
	FVector OverviewLocation = FVector(0.f, 460000.f, 500000.f);

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Vuelo")
	FVector OverviewTarget = FVector(0.f, -24000.f, 0.f);

	/** Velocidad actual en cm/s (para mostrarla en un HUD). */
	UFUNCTION(BlueprintPure, Category = "Vuelo")
	float GetCurrentSpeed() const { return Velocity.Size(); }

protected:
	virtual void BeginPlay() override;

private:
	FVector Velocity = FVector::ZeroVector;
};
