using FluentValidation;
using TravelingApplication.Models;

namespace TravelingApplication.ModelValidators
{
    public class GetFoodInformationRequestModelValidator : AbstractValidator<GetFoodInformationRequestModel>
    {
        public GetFoodInformationRequestModelValidator()
        {
            RuleFor(model => model.Country).NotEmpty();
        }
    }
}
